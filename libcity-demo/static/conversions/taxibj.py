#!/usr/bin/env python3
"""TaxiBJ -> LibCity 2.0, using only numpy, h5py and the Python standard library.

Run python taxibj.py next to raw_data.zip to rebuild TAXIBJ.zip in place.
Or: python taxibj.py --source input/TAXIBJ --output output/TAXIBJ.zip
The input can be a ZIP with input/TAXIBJ/*.h5 or the directory of five H5s.

Local adaptation of LibCity's taxibj.py and the validated weather dedup step:
https://github.com/LibCity/Bigscity-LibCity-Datasets/blob/51e52a67bdc0fe5707966a72b68d2ae07c7acae0/taxibj.py
Source discussion: https://github.com/TolicWang/DeepST/issues/3
Retain full days only, preserve original ext_id and grid order, reject conflicting
weather for the same timestamp, and use the historical package's epsilon (0).
"""
import argparse
import io
import json
import os
import tempfile
from datetime import datetime
from itertools import groupby
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

import h5py
import numpy as np

ROOT = Path(__file__).resolve().parent
YEARS = (2013, 2014, 2015, 2016)
SIZE = 32
SLOTS = 48
FEATURES = ['Temperature', 'WindSpeed'] + [f'Weather{i}' for i in range(17)]


def read_h5(source, name, *fields):
    if source.is_dir():
        data = source / name
    else:
        member = 'input/TAXIBJ/' + name
        with ZipFile(source) as archive:
            if archive.namelist().count(member) != 1:
                raise ValueError(f'Expected exactly one {member}')
            data = io.BytesIO(archive.read(member))
    with h5py.File(data, 'r') as h5:
        return tuple(h5[key][:] for key in fields)


def timestamp(label):
    # The public H5 labels end in 01..48. Preserve LibCity's Z convention.
    if len(label) != 10 or not label.isdigit() or not 1 <= int(label[8:]) <= SLOTS:
        raise ValueError(f'Invalid TaxiBJ slot: {label}')
    day = datetime.strptime(label[:8], '%Y%m%d').date()
    hour, half = divmod(int(label[8:]) - 1, 2)
    return f'{day}T{hour:02d}:{half * 30:02d}:00Z'


def deduplicate(times, values):
    """Retain first record in source order, never silently choose conflicting values."""
    if values.shape != (len(times), len(FEATURES)) or not np.isfinite(values).all():
        raise ValueError('Invalid meteorological shape or non-finite feature')
    first = {}
    for index, time in enumerate(times):
        previous = first.setdefault(time, index)
        if previous != index and not np.array_equal(values[previous], values[index]):
            raise ValueError(f'Conflicting weather at {time}: rows {previous} and {index}')
    return first


def write_weather(source, archive):
    dates, temp, wind, weather = read_h5(
        source, 'BJ_Meteorology.h5', 'date', 'Temperature', 'WindSpeed', 'Weather')
    times = [timestamp(d) for d in dates.astype(str)]
    values = np.column_stack((temp, wind, weather))
    first = deduplicate(times, values)
    with archive.open('TAXIBJ.ext', 'w') as dest:
        dest.write(('ext_id,time,' + ','.join(FEATURES) + '\r\n').encode())
        for time, index in first.items():
            features = ','.join(map(str, values[index].tolist()))
            dest.write(f'{index},{time},{features}\r\n'.encode())
    print(f'Weather: {len(times)} -> {len(first)}, removed {len(times)-len(first)} duplicates')
    return set(first)


def write_grid(source, archive, year, weather_times):
    dates, data = read_h5(source, f'BJ{year%100:02d}_M32x32_T30_InOut.h5', 'date', 'data')
    dates = dates.astype(str).tolist()
    if data.shape != (len(dates), 2, SIZE, SIZE) or dates != sorted(dates):
        raise ValueError(f'{year}: invalid flow shape or unordered dates')
    times = [timestamp(d) for d in dates]
    keep = []
    for day, group in groupby(range(len(dates)), key=lambda i: dates[i][:8]):
        rows = list(group)
        if [int(dates[i][8:]) for i in rows] == list(range(1, SLOTS + 1)):
            keep.extend(rows)
    times = [times[i] for i in keep]
    missing = set(times) - weather_times
    if not times or missing:
        raise ValueError(f'{year}: no full days or missing weather at {len(missing)} timestamps')
    data = data[keep]
    if not np.isfinite(data).all() or (data < 0).any():
        raise ValueError(f'{year}: non-finite or negative flow')
    # One cell at a time, all its timestamps in order; no multi-million-row list.
    with archive.open(f'TAXIBJ{year}.grid', 'w') as dest:
        dest.write(b'dyna_id,type,time,row_id,column_id,inflow,outflow\r\n')
        for cell in range(SIZE * SIZE):
            row, col = divmod(cell, SIZE)
            start = cell * len(times)
            incoming, outgoing = data[:, :, row, col].T.tolist()
            block = ''.join(
                f'{i},state,{t},{row},{col},{a},{b}\r\n'
                for i, (t, a, b) in enumerate(zip(times, incoming, outgoing), start))
            dest.write(block.encode())
    print(f'{year}: {len(dates)} -> {len(times)} steps; {len(times)*SIZE*SIZE} rows')


def write_metadata(archive):
    geo = ['geo_id,type,coordinates,row_id,column_id']
    geo.extend(f'{i},Polygon,[],{i//SIZE},{i%SIZE}' for i in range(SIZE * SIZE))
    archive.writestr('TAXIBJ.geo', '\r\n'.join(geo) + '\r\n')
    config = {
        'geo': {'including_types': ['Polygon'], 'Polygon': {'row_id': 'num', 'column_id': 'num'}},
        'grid': {'including_types': ['state'], 'state': {
            'row_id': SIZE, 'column_id': SIZE, 'inflow': 'num', 'outflow': 'num'}},
        'info': {
            'data_col': ['inflow', 'outflow'], 'ext_col': FEATURES,
            'data_files': [f'TAXIBJ{year}' for year in YEARS],
            'geo_file': 'TAXIBJ', 'ext_file': 'TAXIBJ', 'output_dim': 2,
            'time_intervals': 1800, 'init_weight_inf_or_zero': 'inf',
            'set_weight_link_or_dist': 'dist', 'calculate_weight_adj': False,
            'weight_adj_epsilon': 0,
        },
    }
    archive.writestr('config.json', json.dumps(config, indent=2).replace('\n', '\r\n') + '\r\n')


def convert(source, output):
    if output.suffix.lower() != '.zip' or source.resolve() == output.resolve():
        raise ValueError('Output must be a ZIP distinct from the original data')
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        result = Path(tmp) / 'TAXIBJ.zip'
        with ZipFile(result, 'w', compression=ZIP_DEFLATED, compresslevel=6) as archive:
            write_metadata(archive)
            weather_times = write_weather(source, archive)
            for year in YEARS:
                write_grid(source, archive, year, weather_times)
        with ZipFile(result) as archive:
            bad = archive.testzip()
            if bad is not None:
                raise ValueError(f'CRC verification failed: {bad}')
        os.replace(result, output)
    print('Saved:', output)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=ROOT / 'raw_data.zip')
    parser.add_argument('--output', type=Path, default=ROOT / 'TAXIBJ.zip')
    args = parser.parse_args()
    convert(args.source, args.output)
