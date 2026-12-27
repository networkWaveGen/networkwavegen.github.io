#!/usr/bin/env python3
"""BJ taxi (START): put raw_data.zip beside this script and run python bj_taxi.py.

Local single-file conversion, not an official release. Research use only; see
BJ_data/readme.md in the input. Based on the processing conventions in
https://github.com/aptx1231/START/tree/8e5dfca136b63fab402ea43a9a5bf5fffed5074b
(setup_vocab.py, bert_vocab.py, trans_prob.py, base_dataset.py).
Local split: by start_time in Nov 2015, days 1-18/19-24/25-30.
Keeps full paths in CSV. For stats: seq_len=128, merge=True, min_freq=1,
use_mask=True, directed K=1. Sparse counts rather than dense adjacency.
Tested with Python 3.12, pandas 2.3.3, numpy 2.2.6. No START checkout needed
to convert. Read the resulting vocabulary with START's WordVocab class.
"""
import argparse
from collections import Counter
from contextlib import ExitStack
import json
import os
from pathlib import Path
import pickle
import shutil
import sys
from tempfile import TemporaryDirectory
import types
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
ROAD = "bj_roadmap_edge_bj_True_1_merge"
PARTS = {"train": 656221, "eval": 210019, "test": 152072}
NOTE = ("Research only. Local chronological split of START BJ_data by start_time: "
        "Nov 1-18, 19-24, 25-30. NOT an official split. No trim/shift or retrieval files. "
        "setup_vocab.py, sparse K=1 probabilities and degree features. Not a LibCity-modernization native dataset.")


def check(ok, description):
    if not ok:
        raise ValueError(description)


def split_trips(archive, folder, road_ids):
    folder.mkdir(parents=True)
    counts = Counter()
    freqs = {k: Counter() for k in PARTS}
    transitions, users, ids = Counter(), set(), set()
    with ExitStack() as stack:
        source = stack.enter_context(archive.open("BJ_data/traj_bj_11.csv"))
        header = source.readline()
        check(header.strip() == b"id;path;tlist;length;speed;duration;hop;usr_id;traj_id;vflag;start_time",
              "Unexpected BJ trajectory header")
        files = {k: stack.enter_context((folder / f"bj_{k}.csv").open("wb")) for k in PARTS}
        for f in files.values():
            f.write(header)
        for n, row in enumerate(source, 1):
            fields = row.rstrip(b"\r\n").split(b";")
            day = fields[10]
            check(len(fields) == 11 and b"2015-11-01" <= day <= b"2015-11-30", f"Bad row/date: {n}")
            key = "train" if day < b"2015-11-19" else "eval" if day < b"2015-11-25" else "test"
            tid = int(fields[0])
            path, times = map(json.loads, fields[1:3])
            check(tid not in ids and path and len(path) == len(times) == int(fields[6])
                  and times[-1] - times[0] == int(fields[5]) and road_ids.issuperset(path)
                  and all(a <= b for a, b in zip(times, times[1:])), f"Bad trajectory: {n}")
            ids.add(tid)
            users.add(fields[7].decode())
            files[key].write(row)
            counts[key] += 1
            seq = path[:128]
            freqs[key].update(seq)
            if key == "train":
                transitions.update(zip(seq, seq[1:]))
            if n % 200000 == 0:
                print("Trajectories:", n, flush=True)
    check(counts == PARTS and len(users) == 1677, f"Incomplete BJ release: {counts}")
    merged = Counter()
    for part in PARTS:
        merged.update(freqs[part])
    print("Split:", dict(counts), flush=True)
    return merged, users, transitions


def write_vocab(root, freq, users):
    # Store the exact module/class name expected by START's pickle loader.
    # Only the instance state is serialized; no external model code is needed.
    name = "libcity.data.dataset.bert_vocab"
    module = types.ModuleType(name)
    module.WordVocab = type("WordVocab", (), {"__module__": name})
    v = module.WordVocab()
    v.pad_index, v.unk_index, v.sos_index, v.mask_index = range(4)
    v.freqs = freq
    v.index2loc = ["<pad>", "<unk>", "<sos>", "<mask>"]
    v.del_edge = []
    v.all_edge = sorted(freq, key=lambda x: (-freq[x], x))
    v.index2loc.extend(v.all_edge)
    v.loc2index = {x: i for i, x in enumerate(v.index2loc)}
    v.vocab_size = len(v.index2loc)
    v.index2usr = ["<pad>", "<unk>"] + sorted(users)
    v.usr2index = {x: i for i, x in enumerate(v.index2usr)}
    v.user_num = len(v.index2usr)
    # Register the parent packages for pickle's import check, then restore them.
    chain = ("libcity", "libcity.data", "libcity.data.dataset", name)
    previous = {k: sys.modules.get(k) for k in chain}
    packages = [types.ModuleType(k) for k in chain[:-1]] + [module]
    for parent, child in zip(packages, packages[1:]):
        parent.__path__ = []
        setattr(parent, child.__name__.split(".")[-1], child)
    sys.modules.update(zip(chain, packages))
    try:
        with (root / "vocab_bj_True_1_merge.pkl").open("wb") as f:
            pickle.dump(v, f, protocol=4)
    finally:
        for key, value in previous.items():
            if value is None:
                del sys.modules[key]
            else:
                sys.modules[key] = value


def write_network(root, geo, rel, freq, transitions):
    dest = root / ROAD
    dest.mkdir()
    geo = geo[geo.geo_id.isin(freq.keys())].copy()
    rel = rel[rel.origin_id.isin(freq.keys()) & rel.destination_id.isin(freq.keys())].copy()
    check(len(geo) == len(freq) == 38479 and len(rel) == 93981, "Unexpected road counts")

    def save_csv(frame, suffix):
        frame.to_csv(dest / (ROAD + suffix), index=False, lineterminator="\n")

    save_csv(geo, ".geo")
    save_csv(rel, ".rel")
    config = {"info": {"geo_file": ROAD, "rel_file": ROAD}}
    (dest / "config.json").write_text(json.dumps(config, indent=4), encoding="utf-8")
    geo = pd.read_csv(dest / (ROAD + ".geo"))
    rel = rel[["origin_id", "destination_id"]]
    neighbors = {x: [] for x in geo.geo_id}
    order = {x: i for i, x in enumerate(neighbors)}
    for x, y in rel.itertuples(index=False, name=None):
        neighbors[x].append(y)
    incoming = Counter()
    for x, values in neighbors.items():
        neighbors[x] = sorted(set(values), key=order.get)
        incoming.update(neighbors[x])
    geo["outdegree"] = [len(neighbors[x]) for x in neighbors]
    geo["indegree"] = [incoming[x] for x in neighbors]
    save_csv(geo, "_withdegree.geo")
    save_csv(rel, "_withdegree.rel")

    # START normalizes by arrivals at the destination, not departures.
    totals = Counter()
    for (x, y), count in transitions.items():
        check(y in neighbors[x], "Off-network transition")
        totals[y] += count
    probs = {f"{x}_{y}": transitions[x, y] / max(1, totals[y])
             for x, values in neighbors.items() for y in values}
    for label, values in [("neighbors", neighbors), ("trans_prob", probs)]:
        (dest / f"{ROAD}_{label}_1.json").write_text(json.dumps(values), encoding="utf-8")

    geo = pd.read_csv(dest / (ROAD + "_withdegree.geo"))
    length = geo.length
    columns = ["lanes", "maxspeed", "highway", "outdegree", "indegree"]
    features = np.column_stack([(length-length.min()) / (length.max()-length.min())]
                              + [pd.get_dummies(geo[c], dtype=float).values for c in columns])
    check(features.shape == (38479, 43) and np.isfinite(features).all(), "Invalid features")
    np.save(dest / (ROAD + "_node_features_degree.npy"), features, allow_pickle=False)
    print("Roads:", len(geo), "links:", len(rel), flush=True)


def convert(source, output):
    check(source.resolve() != output.resolve(), "Input and output must differ")
    with TemporaryDirectory(dir=output.parent, prefix=".bj-") as tmp:
        base = Path(tmp)
        root = base / "raw_data"
        with ZipFile(source) as archive:
            def read_table(ext):
                with archive.open("BJ_data/bj_roadmap_edge/bj_roadmap_edge." + ext) as f:
                    return pd.read_csv(f)
            geo, rel = read_table("geo"), read_table("rel")
            check(geo.geo_id.is_unique and len(geo) == 40306 and len(rel) == 101024,
                  "Expected the START BJ_data road network")
            freq, users, counts = split_trips(archive, root / "bj", set(geo.geo_id))
        write_vocab(root, freq, users)
        write_network(root, geo, rel, freq, counts)
        (base / "README.txt").write_bytes(NOTE.encode())
        files = sorted(p for p in base.rglob("*") if p.is_file())
        target = base / "bj_taxi.zip"
        with ZipFile(target, "w") as out:
            for path in files:
                entry = ZipInfo(path.relative_to(base).as_posix())
                entry.compress_type = ZIP_DEFLATED
                entry.file_size = path.stat().st_size
                with path.open("rb") as src, out.open(entry, "w") as dst:
                    shutil.copyfileobj(src, dst, 1024 * 1024)
        with ZipFile(target) as out:
            check(len(out.namelist()) == 13 and out.testzip() is None, "ZIP validation failed")
        os.replace(target, output)
    print("OK:", output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=HERE / "raw_data.zip")
    parser.add_argument("--output", type=Path, default=HERE / "bj_taxi.zip")
    args = parser.parse_args()
    convert(args.input, args.output)

