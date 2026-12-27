"""Build the corrected BIKEDC (2020 Q3) LibCity archive.
Python 3.10+, numpy and pandas. Run: python bikedc.py
--input accepts raw_data.zip, an extracted source root, or the CSV directory.
Times are local wall times, with the historical LibCity Z label, not UTC conversion.
The grid is frozen to the published BIKEDC polygons; no legacy ZIP is needed.
Only the 2020 ride_id schema is supported; bike numbers are not ride identifiers.
"""
import argparse
import hashlib
import io
import json
import os
import tempfile
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

import numpy as np
import pandas as pd


STEM = "BIKEDC202007-202009"
MONTHS = ("202007", "202008", "202009")
START, STOP = pd.Timestamp("2020-07-01"), pd.Timestamp("2020-10-01")
HOUR = pd.Timedelta(hours=1)
LAT = (38.783, 38.804, 38.825, 38.847, 38.868, 38.890, 38.911, 38.933,
       38.954, 38.976, 38.997, 39.019, 39.040, 39.061, 39.083, 39.104, 39.126)
LON = (-77.368, -77.301, -77.233, -77.165, -77.097, -77.029, -76.961,
       -76.893, -76.826)
ROWS, COLS = len(LAT) - 1, len(LON) - 1
SIZE = ROWS * COLS
TOL = 0.0005 + 1e-12  # half of the published coordinate precision
COORDS = ["start_lat", "start_lng", "end_lat", "end_lng"]
TEXT = ["ride_id", "start_station_id", "end_station_id",
        "start_station_name", "end_station_name"]
TIMES = ["started_at", "ended_at"]


def load_orders(source, stats):
    frames = []
    stats["sources"] = {}
    for month in MONTHS:
        name = month + "-capitalbikeshare-tripdata.csv"
        member = "input/BikeDC/" + name
        if source.is_dir():
            path = source / member if (source / member).is_file() else source / name
            content = path.read_bytes()
        else:
            with ZipFile(source) as z:
                if z.namelist().count(member) != 1:
                    raise ValueError("Expected one copy of " + member)
                content = z.read(member)
        frame = pd.read_csv(io.BytesIO(content), dtype=str, keep_default_na=False)
        missing = set(TEXT + COORDS + TIMES).difference(frame.columns)
        if missing:
            raise ValueError(f"{name}: missing fields {sorted(missing)}")
        stats["sources"][month] = [len(frame), hashlib.sha256(content).hexdigest()]
        frames.append(frame)
    return pd.concat(frames, ignore_index=True)


def clean(df, stats):
    stats["raw"] = len(df)
    for col in TEXT:
        df[col] = df[col].str.strip().replace("", pd.NA)
    df = df.drop_duplicates().copy()
    stats["duplicate_rows"] = stats["raw"] - len(df)
    conflict = df.ride_id.notna() & df.ride_id.duplicated(keep=False)
    stats["conflict_rows"] = int(conflict.sum())
    if conflict.any():
        stats["conflict_ids"] = sorted(df.loc[conflict, "ride_id"].unique().tolist())
        df = df.loc[~conflict].copy()
    for col in TIMES:
        df[col] = pd.to_datetime(df[col], format="%Y-%m-%d %H:%M:%S", errors="coerce")
    for col in COORDS:
        df[col] = pd.to_numeric(df[col], errors="coerce")
    valid = df[TEXT].notna().all(axis=1) & np.isfinite(df[COORDS]).all(axis=1)
    for col in TIMES:
        valid &= (df[col] >= START) & (df[col] < STOP)
    df = df.loc[valid]
    stats["complete_in_period"] = len(df)
    df = df.loc[df[COORDS].ne(0).all(axis=1)]
    stats["nonzero"] = len(df)
    stats["negative_duration"] = int((df.ended_at < df.started_at).sum())
    stats["zero_duration"] = int((df.ended_at == df.started_at).sum())
    df = df.loc[df.ended_at > df.started_at]
    stats["positive_duration"] = len(df)
    inside = np.ones(len(df), dtype=bool)
    for axis, edges in (("lat", LAT), ("lng", LON)):
        xy = df[["start_" + axis, "end_" + axis]].to_numpy()
        stats[axis + "_below"] = int((xy < edges[0]).any(axis=1).sum())
        stats[axis + "_above"] = int((xy > edges[-1]).any(axis=1).sum())
        inside &= ((xy >= edges[0] - TOL) & (xy <= edges[-1] + TOL)).all(axis=1)
    stats["outside_tolerance"] = int((~inside).sum())
    df = df.loc[inside & (df.start_station_id != df.end_station_id)]
    stats["different_stations"] = len(df)
    if not df.ride_id.is_unique or df.empty:
        raise ValueError("No usable trips or non-unique ride IDs")
    return df


def locate(values, edges):
    """Left-closed cells. Only rounding spillover may be clipped."""
    x = np.asarray(values, dtype=float)
    if not np.all(np.isfinite(x) & (x >= edges[0] - TOL) & (x <= edges[-1] + TOL)):
        raise ValueError("Coordinate outside rounded grid")
    return np.clip(np.searchsorted(edges, x, side="right") - 1, 0, len(edges) - 2)


def build_flows(df, clock, stats):
    def cell(endpoint):
        return (locate(df[endpoint + "_lat"], LAT) * COLS
                + locate(df[endpoint + "_lng"], LON))

    origin, dest = cell("start"), cell("end")
    keep = origin != dest
    dep = ((df.started_at - START) // HOUR).to_numpy()[keep]
    arr = ((df.ended_at - START) // HOUR).to_numpy()[keep]
    stats["cross_grid"] = int(keep.sum())
    stats["cross_hour"] = int((dep != arr).sum())
    if not len(dep) or dep.min() < 0 or arr.max() >= len(clock) or (arr < dep).any():
        raise ValueError("Invalid time bins or empty output")
    n = SIZE * len(clock)
    incoming = np.bincount(dest[keep] * len(clock) + arr, minlength=n)
    outgoing = np.bincount(origin[keep] * len(clock) + dep, minlength=n)
    if not (incoming.sum() == outgoing.sum() == stats["cross_grid"]):
        raise ValueError("Trip conservation failed")
    cells = np.repeat(np.arange(SIZE), len(clock))
    return pd.DataFrame(dict(dyna_id=np.arange(n), type="state",
                             time=np.tile(clock.strftime("%Y-%m-%dT%H:%M:%SZ"), SIZE),
                             row_id=cells // COLS, column_id=cells % COLS,
                             inflow=incoming.astype(float), outflow=outgoing.astype(float)))


def geometry():
    records = []
    for r, (s, n) in enumerate(zip(LAT, LAT[1:])):
        for c, (w, e) in enumerate(zip(LON, LON[1:])):
            polygon = [[[w, s], [e, s], [e, n], [w, n], [w, s]]]
            records.append((r * COLS + c, "Polygon", json.dumps(polygon), r, c))
    return pd.DataFrame(records, columns=["geo_id", "type", "coordinates", "row_id", "column_id"])


def config():
    return {
        "geo": {"including_types": ["Polygon"], "Polygon": {"row_id": "num", "column_id": "num"}},
        "grid": {"including_types": ["state"], "state": {
            "row_id": ROWS, "column_id": COLS, "inflow": "num", "outflow": "num"}},
        "info": {"data_col": ["inflow", "outflow"], "data_files": [STEM],
                 "geo_file": STEM, "output_dim": 2, "init_weight_inf_or_zero": "inf",
                 "set_weight_link_or_dist": "dist", "calculate_weight_adj": False,
                 "weight_adj_epsilon": 0.1, "time_intervals": int(HOUR.total_seconds())}
    }


def write_zip(path, grid):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        temp = Path(tmp.name)
    try:
        with ZipFile(temp, "w") as z:
            for name, text in [(STEM + ".geo", geometry().to_csv(index=False, lineterminator="\n")),
                               (STEM + ".grid", grid.to_csv(index=False, lineterminator="\n")),
                               ("config.json", json.dumps(config(), indent=2) + "\n")]:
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
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--input", type=Path, default=Path("raw_data.zip"))
    ap.add_argument("--output", type=Path, default=Path("BIKEDC.zip"))
    args = ap.parse_args()
    if args.output.resolve() == args.input.resolve() or args.output.suffix.lower() != ".zip":
        ap.error("Output must be a ZIP distinct from the source")
    stats = {}
    orders = clean(load_orders(args.input, stats), stats)
    clock = pd.date_range(START, periods=(STOP - START) // HOUR, freq=HOUR)
    grid = build_flows(orders, clock, stats)
    stats["rows"] = len(grid)
    stats["hours"] = len(clock)
    write_zip(args.output, grid)
    stats["zip_sha256"] = hashlib.sha256(args.output.read_bytes()).hexdigest()
    print(json.dumps(stats, indent=2))


if __name__ == "__main__":
    main()
