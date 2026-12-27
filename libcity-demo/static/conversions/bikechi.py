"""LibCity 2.0 corrected BIKECHI: Divvy cross-cell departures and arrivals.
python bikechi.py --interval 1800  (or 3600); needs numpy, pandas, Python 3.10+.
Default input: raw_data.zip. Output: version-specific ZIP in --output-dir.
Frozen boundaries from the published BIKECHI202007-202009.geo. Times use
Chicago local wall time with the historical LibCity Z label, not converted UTC.
Based on the Divvy schema and LibCity-Datasets bikechi.py (51e52a6); not
a byte reproduction of the upstream data or the original conversion rules.
"""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import tempfile
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

import numpy as np
import pandas as pd

STEM = "BIKECHI202007-202009"
START, STOP = pd.Timestamp("2020-07-01"), pd.Timestamp("2020-10-01")
LON = (-87.774, -87.761, -87.747, -87.733, -87.720, -87.706, -87.692,
       -87.679, -87.665, -87.651, -87.638, -87.624, -87.610, -87.597,
       -87.583, -87.569, -87.556, -87.542, -87.528)
LAT = (41.658, 41.685, 41.712, 41.739, 41.766, 41.794, 41.821, 41.848,
       41.875, 41.902, 41.929, 41.956, 41.983, 42.011, 42.038, 42.065)
ROWS, COLS = len(LAT)-1, len(LON)-1
SIZE = ROWS * COLS
TOL = 0.0005 + 1e-12  # half of the published precision, exterior only
IDS = ["start_station_id", "end_station_id"]
TEXT = ["ride_id", *IDS, "start_station_name", "end_station_name"]
TIMES = ["started_at", "ended_at"]
COORDS = ["start_lat", "start_lng", "end_lat", "end_lng"]


def load_orders(source, stats):
    months = []
    stats["sources"] = {}
    with ZipFile(source) as z:
        for month in ("202007", "202008", "202009"):
            member = f"input/BIKECHI/{month}-divvy-tripdata.csv"
            if z.namelist().count(member) != 1:
                raise ValueError("Expected one copy of " + member)
            content = z.read(member)
            frame = pd.read_csv(io.BytesIO(content), dtype=str, keep_default_na=False)
            missing = set(TEXT + TIMES + COORDS).difference(frame.columns)
            if missing:
                raise ValueError(f"{member}: missing {sorted(missing)}")
            stats["sources"][month] = [len(frame), hashlib.sha256(content).hexdigest()]
            months.append(frame)
    return pd.concat(months, ignore_index=True)


def clean(df, stats):
    stats["raw"] = len(df)
    df = df.drop_duplicates().copy()
    stats["duplicate_rows"] = stats["raw"] - len(df)
    for col in TEXT:
        df[col] = df[col].astype("string").str.strip().replace("", pd.NA)
    conflict = df.ride_id.notna() & df.ride_id.duplicated(keep=False)
    stats["conflict_rows"] = int(conflict.sum())
    if conflict.any():
        bad = df.loc[conflict, "ride_id"].unique()
        raise ValueError(f"{len(bad)} conflicting ride IDs, {conflict.sum()} rows: {bad[:10]}")
    for col in TIMES:
        df[col] = pd.to_datetime(df[col], format="%Y-%m-%d %H:%M:%S", errors="coerce")
    for col in COORDS:
        df[col] = pd.to_numeric(df[col], errors="coerce")
    stats["invalid_time"] = int(df[TIMES].isna().any(axis=1).sum())
    stats["raw_missing_coords"] = int(df[COORDS].isna().any(axis=1).sum())
    ok = ((df[TIMES] >= START) & (df[TIMES] < STOP)).all(axis=1)
    stats["period"] = int(ok.sum())
    ok &= df[IDS].notna().all(axis=1)
    stats["with_station_ids"] = int(ok.sum())
    ok &= df[TEXT].notna().all(axis=1)
    ok &= (np.isfinite(df[COORDS]) & df[COORDS].ne(0)).all(axis=1)
    stats["complete"] = int(ok.sum())
    stats["negative"] = int((ok & (df.ended_at < df.started_at)).sum())
    stats["zero"] = int((ok & (df.ended_at == df.started_at)).sum())
    ok &= df.ended_at > df.started_at
    stats["positive"] = int(ok.sum())
    spill = np.zeros(len(df), dtype=bool)
    for axis, edges in (("lat", LAT), ("lng", LON)):
        x = df[["start_"+axis, "end_"+axis]].to_numpy()
        ok &= ((x >= edges[0]-TOL) & (x <= edges[-1]+TOL)).all(axis=1)
        spill |= ((x < edges[0]) | (x > edges[-1])).any(axis=1)
    stats["in_bounds"] = int(ok.sum())
    stats["rounding_trips"] = int((ok & spill).sum())
    ok &= df.start_station_id.ne(df.end_station_id).fillna(False)
    stats["different_stations"] = int(ok.sum())
    return df.loc[ok, TIMES + COORDS].copy()


def locate(values, edges):
    """Interior edges belong to the upper cell; maximum in last cell."""
    x = np.asarray(values, dtype=float)
    if not np.all(np.isfinite(x) & (x >= edges[0]-TOL) & (x <= edges[-1]+TOL)):
        raise ValueError("Outside the rounded grid")
    return np.clip(np.searchsorted(edges, x, side="right") - 1, 0, len(edges)-2)


def flows(df, interval, stats):
    def cell(prefix):
        return locate(df[prefix+"_lat"], LAT)*COLS + locate(df[prefix+"_lng"], LON)

    origin, dest = cell("start"), cell("end")
    keep = origin != dest
    step = pd.Timedelta(seconds=interval)
    nt = (STOP - START) // step
    clock = pd.date_range(START, periods=nt, freq=step)
    dep = ((df.started_at - START) // step).to_numpy()[keep]
    arr = ((df.ended_at - START) // step).to_numpy()[keep]
    if not len(dep) or dep.min() < 0 or arr.max() >= nt or (arr < dep).any():
        raise ValueError("Empty data or invalid bins")
    stats.update(cross_grid=len(dep), cross_time=int((dep != arr).sum()),
                 steps=nt, rows=nt*SIZE)
    n = nt * SIZE
    ins = np.bincount(dest[keep]*nt + arr, minlength=n)
    outs = np.bincount(origin[keep]*nt + dep, minlength=n)
    if not (ins.sum() == outs.sum() == len(dep)):
        raise ValueError("Non-conserved flows")
    cells = np.repeat(np.arange(SIZE), nt)
    return pd.DataFrame(dict(dyna_id=np.arange(n), type="state",
                             time=np.tile(clock.strftime("%Y-%m-%dT%H:%M:%SZ"), SIZE),
                             row_id=cells//COLS, column_id=cells%COLS,
                             inflow=ins.astype(float), outflow=outs.astype(float)))


def geometry():
    rows = []
    for r, (s, n) in enumerate(zip(LAT, LAT[1:])):
        for c, (w, e) in enumerate(zip(LON, LON[1:])):
            ring = [[w,s], [e,s], [e,n], [w,n], [w,s]]
            rows.append((r*COLS+c, "Polygon", json.dumps([ring]), r, c))
    return pd.DataFrame(rows, columns=["geo_id", "type", "coordinates", "row_id", "column_id"])


def config(interval):
    return {
        "geo": {"including_types": ["Polygon"], "Polygon": {"row_id":"num","column_id":"num"}},
        "grid": {"including_types": ["state"], "state": {
            "row_id": ROWS, "column_id": COLS, "inflow":"num", "outflow":"num"}},
        "info": {"data_col":["inflow","outflow"], "data_files":[STEM], "geo_file":STEM,
                 "output_dim":2, "init_weight_inf_or_zero":"inf", "set_weight_link_or_dist":"dist",
                 "calculate_weight_adj":False, "weight_adj_epsilon":0.1, "time_intervals":interval}
    }


def write_zip(path, grid, interval):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        temp = Path(f.name)
    try:
        with ZipFile(temp, "w") as z:
            for name, text in [(STEM+".geo", geometry().to_csv(index=False, lineterminator="\n")),
                               (STEM+".grid", grid.to_csv(index=False, lineterminator="\n")),
                               ("config.json", json.dumps(config(interval), indent=2)+"\n")]:
                entry = ZipInfo(name)
                entry.external_attr = 0o100644 << 16
                z.writestr(entry, text.encode("utf-8"), compress_type=ZIP_DEFLATED)
        with ZipFile(temp) as z:
            if z.testzip() is not None:
                raise ValueError("Output CRC check failed")
        temp.chmod(0o644)
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--interval", type=int, choices=(1800, 3600), required=True)
    parser.add_argument("--input", type=Path, default=Path("raw_data.zip"))
    parser.add_argument("--output-dir", type=Path, default=Path("."))
    args = parser.parse_args()
    path = args.output_dir / (STEM + ("-3600" if args.interval == 3600 else "") + ".zip")
    if path.resolve() == args.input.resolve():
        parser.error("Input and output must be distinct")
    stats = {"interval":args.interval}
    orders = clean(load_orders(args.input, stats), stats)
    grid = flows(orders, args.interval, stats)
    write_zip(path, grid, args.interval)
    stats["zip_sha256"] = hashlib.sha256(path.read_bytes()).hexdigest()
    print(json.dumps(stats, indent=2))


if __name__ == "__main__":
    main()

