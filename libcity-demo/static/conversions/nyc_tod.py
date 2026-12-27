#!/usr/bin/env python3
"""NYC_TOD: LibCity 6c5f18b7 conversion with a synchronized half-hour calendar.

Adapted from https://github.com/LibCity/Bigscity-LibCity-Datasets/blob/6c5f18b769782bbcaa5e7616443fb737b0f3ae3c/nyc_tod.py
Source: https://github.com/liulingbo918/CSTN
Run: python nyc_tod.py [--input raw_data.zip OR extracted-directory] [--output NYC_TOD.zip]
Defaults: raw_data.zip beside the script.
Output: NYC_TOD.zip beside the script. Requirements: Python 3.9+, NumPy. The .npy files are legacy pickled dictionaries;
verify each original payload before loading. The Z suffix is LibCity's label format,
not evidence of a measured UTC offset. No DST conversion or resampling is applied.
"""
import argparse
import csv
import hashlib
import io
import json
import os
import tempfile
import zipfile
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent
NAME = "NYC_TOD"
START = datetime(2014, 1, 1)
INTERVAL = 1800
STEPS, ROWS, COLS = 17520, 15, 5
NODES = ROWS * COLS
INPUTS = {
    "meta.npy": (1121611, "443ca8d895c81fb0363dc011204ec91351a87fe34def6faf70215c22280619d3"),
    "oddata.npy": (788400336, "8b9bc4c1543162fab0507001ca974b408bfdbcfdb104e80435f4cfd2e25ab283"),
    "weather.npy": (4064971, "f604f43bdbff99d0db17fe7bd4175de480d4a297baad963a0aaabaa34fe8789e"),
}


def read_array(source, name):
    size, digest = INPUTS[name]
    if source.is_dir():
        with (source / name).open("rb") as f:
            data = f.read(size + 1)
    else:
        with zipfile.ZipFile(source) as z, z.open(name) as f:
            data = f.read(size + 1)
    if len(data) != size or hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"{name}: not the verified CSTN NYC-TOD source file")
    return np.load(io.BytesIO(data), allow_pickle=True, encoding="latin1")[()][0]


def calendar(meta):
    dates = [START + timedelta(seconds=INTERVAL * t) for t in range(STEPS)]
    weekday = np.array([d.weekday() for d in dates])
    expected = np.column_stack((np.eye(7)[weekday], weekday < 5))
    if not np.array_equal(meta, expected):
        raise ValueError("meta.npy disagrees with the 2014 calendar")
    return [d.strftime("%Y-%m-%dT%H:%M:%SZ") for d in dates]


def config():
    return {
        "geo": {"including_types": ["Polygon"], "Polygon": {"row_id": "num", "column_id": "num"}},
        "ext": {"including_types": [""]},
        "gridod": {"including_types": ["state"],
                   "state": {"row_id": ROWS, "column_id": COLS, "flow": "num"}},
        "info": {"data_col": ["flow"], "data_files": [NAME], "geo_file": NAME,
                 "ext_file": NAME, "output_dim": 1, "init_weight_inf_or_zero": "inf",
                 "set_weight_link_or_dist": "dist", "calculate_weight_adj": False,
                 "weight_adj_epsilon": 0.1, "time_intervals": INTERVAL},
    }


def small_files(z, times, weather):
    geo = io.StringIO(newline="")
    writer = csv.writer(geo)
    writer.writerow(["geo_id", "type", "coordinates", "row_id", "column_id"])
    for row in range(ROWS):
        for col in range(COLS):
            # Keep the historical non-contiguous public geo_id, not the tensor offset.
            writer.writerow([row * ROWS + col, "Polygon", "[]", row, col])
    z.writestr(f"{NAME}/{NAME}.geo", geo.getvalue())
    z.writestr(f"{NAME}/config.json", json.dumps(config(), ensure_ascii=False, indent=1))
    ext = io.StringIO(newline="")
    writer = csv.writer(ext)
    writer.writerow(["ext_id", "time", *range(29)])
    for t, values in enumerate(weather):
        writer.writerow([t, times[t], *values])
    z.writestr(f"{NAME}/{NAME}.ext", ext.getvalue())


def gridod(z, times, od):
    # Keep the original origin -> destination -> time order and global 1-based ID.
    # Buffer one OD pair only. The uncompressed file is larger than 4 GiB.
    with z.open(f"{NAME}/{NAME}.gridod", "w", force_zip64=True) as f:
        f.write(b"dyna_id,type,time,origin_row_id,origin_column_id,destination_row_id,destination_column_id,flow\r\n")
        for origin in range(NODES):
            r, c = divmod(origin, COLS)
            series = np.ascontiguousarray(od[:, origin].reshape(STEPS, NODES).T)
            for dest, counts in enumerate(series):
                dr, dc = divmod(dest, COLS)
                pair = f"{r},{c},{dr},{dc}"
                start = (origin * NODES + dest) * STEPS + 1
                rows = (f"{start+t},state,{times[t]},{pair},{flow}\r\n"
                        for t, flow in enumerate(counts.tolist()))
                f.write("".join(rows).encode("ascii"))
            if (origin + 1) % 15 == 0:
                print(f"Origins: {origin + 1}/{NODES}", flush=True)


def convert(source, target):
    if source.resolve() == target.resolve() or target.suffix.lower() != ".zip":
        raise ValueError("Choose a separate output ZIP")
    times = calendar(read_array(source, "meta.npy"))
    weather = read_array(source, "weather.npy")
    od = read_array(source, "oddata.npy")
    if weather.shape != (STEPS, 29) or not np.isfinite(weather).all():
        raise ValueError("Invalid weather matrix")
    if od.shape != (STEPS, NODES, ROWS, COLS) or od.min() < 0:
        raise ValueError("Invalid OD tensor")
    target.parent.mkdir(parents=True, exist_ok=True)
    print(f"Calendar checked: {times[0]} through {times[-1]}; OD sum {od.sum()}", flush=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as temp:
        tmp = Path(temp) / "NYC_TOD.zip"
        with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED, compresslevel=3) as z:
            small_files(z, times, weather)
            gridod(z, times, od)
        with zipfile.ZipFile(tmp) as z:
            bad = z.testzip()
            if bad is not None:
                raise ValueError(f"ZIP integrity failure: {bad}")
        os.replace(tmp, target)
    print(f"Saved {target}: {od.size} OD rows and {len(weather)} weather rows")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    source = ROOT / "raw_data.zip"
    parser.add_argument("--input", type=Path, default=source)
    parser.add_argument("--output", type=Path, default=ROOT / "NYC_TOD.zip")
    args = parser.parse_args()
    convert(args.input, args.output)
