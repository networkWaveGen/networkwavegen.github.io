"""RideAustin Q3 2016, time-corrected derivative of LibCity's austinride.py.
Upstream: https://github.com/LibCity/Bigscity-LibCity-Datasets/blob/51e52a67bdc0fe5707966a72b68d2ae07c7acae0/austinride.py
Keep the original space partition and rider transitions. Never rewrite the
official files. Input: raw_data.zip or the extracted Rides_DataA.csv.
Requires pandas, numpy and IANA time zone data. Output: LibCity ZIP with
AUSTINRIDE/ at the root. Use a fresh data/cache directory for this release.
"""
import argparse
import io
import json
import math
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

import numpy as np
import pandas as pd

ZONE = "America/Chicago"
START = pd.Timestamp("2016-07-01", tz=ZONE).tz_convert("UTC")
STOP = pd.Timestamp("2016-10-01", tz=ZONE).tz_convert("UTC")
HOURS = pd.date_range(START, STOP, inclusive="left", freq="h")
NAME = "AUSTINRIDE20160701-20160930"
ROWS, COLS = 16, 8
RAW = "input/AUSTINRIDE/Rides_DataA.csv"

# Upstream spatial and config helpers, without changing the spatial binning.
def handle_point_geo(df):
    """
    :param df:
    :return: df['geo_id', 'poi_lat', 'poi_lon']
    """
    start = df[['start_location_lat', 'start_location_long']]
    start.columns = ['s_lat', 's_lon']
    end = df[['end_location_lat', 'end_location_long']]
    end.columns = ['s_lat', 's_lon']
    station_data = pd.concat((start, end), axis=0)
    station_data = station_data.drop_duplicates()
    station_data.rename(columns={'s_lat': 'poi_lat', 's_lon': 'poi_lon'},
                        inplace=True)

    station_data = station_data.loc[station_data['poi_lat'].apply(lambda x: x != 0 and x is not None and not math.isnan(x))]
    station_data = station_data.loc[station_data['poi_lon'].apply(lambda x: x != 0 and x is not None and not math.isnan(x))]
    station_num = station_data.shape[0]
    station_data.loc[:, 'geo_id'] = range(0, station_num)
    station_data = station_data[['geo_id', 'poi_lat', 'poi_lon']]

    return station_data


def judge_id(value, dividing_points, equally=True):
    if equally:
        min_v = dividing_points[0]
        interval = dividing_points[1] - dividing_points[0]
        idx = int((value - min_v) / interval)
        max_id = len(dividing_points) - 2
        return min(max_id, idx)
    else:
        for i, num in enumerate(dividing_points):
            if value <= num:
                return i - 1
        return len(dividing_points)


def partition_to_grid(point_geo, row_num, col_num):
    """
    :param point_geo:
    :param row_num:
    :param col_num:
    :return: df['geo_id', 'poi_lat', 'poi_lon', 'row_id', 'column_id']
    """
    # handle row/latitude
    point_geo = point_geo.sort_values(by='poi_lat')
    lat_values = point_geo['poi_lat'].values
    lat_diff = lat_values[-1] - lat_values[0]
    lat_dividing_points = \
        [round(lat_values[0] + lat_diff / row_num * i, 3) for i in range(row_num + 1)]
    point_geo['row_id'] = point_geo.apply(
        lambda x: judge_id(x['poi_lat'], lat_dividing_points),
        axis=1
    )

    # handle col/longitude
    point_geo = point_geo.sort_values(by='poi_lon')
    lon_values = point_geo['poi_lon'].values
    lon_diff = lon_values[-1] - lon_values[0]
    lon_dividing_points = \
        [round(lon_values[0] + lon_diff / col_num * i, 3) for i in range(col_num + 1)]
    point_geo['column_id'] = point_geo.apply(
        lambda x: judge_id(x['poi_lon'], lon_dividing_points),
        axis=1
    )

    # generate gird data (.geo)
    geo_data = pd.DataFrame(
        columns=['geo_id', 'type', 'coordinates', 'row_id', 'column_id'])
    for i in range(row_num):
        for j in range(col_num):
            index = i * col_num + j
            coordinates = [[
                [lon_dividing_points[j], lat_dividing_points[i]],
                [lon_dividing_points[j + 1], lat_dividing_points[i]],
                [lon_dividing_points[j + 1], lat_dividing_points[i + 1]],
                [lon_dividing_points[j], lat_dividing_points[i + 1]],
                [lon_dividing_points[j], lat_dividing_points[i]]
            ]]  # list of list of [lon, lat]
            geo_data.loc[index] = [index, 'Polygon', coordinates, i, j]

    return point_geo, geo_data
def gen_config_geo():
    geo = {"including_types": [
        "Polygon"
    ],
        "Polygon": {
            "row_id": "num",
            "column_id": "num"
        }
    }
    return geo


def gen_config_grid(row_num, column_num):
    grid = {
        "including_types": [
            "state"
        ],
        "state": {
            "row_id": row_num,
            "column_id": column_num,
            "inflow": "num",
            "outflow": "num"
        }
    }
    return grid


def gen_config_info(file_name, interval):
    info = \
        {
            "data_col": [
                "inflow",
                "outflow"
            ],
            "data_files": [
                file_name
            ],
            "geo_file": file_name,
            "output_dim": 2,
            "init_weight_inf_or_zero": "inf",
            "set_weight_link_or_dist": "dist",
            "calculate_weight_adj": False,
            "weight_adj_epsilon": 0.1,
            "time_intervals": interval
        }
    return info

def read_rides(stream):
    fields = ["rider_id", "started_on", "completed_on",
              "start_location_lat", "start_location_long",
              "end_location_lat", "end_location_long"]
    parts = []
    for frame in pd.read_csv(stream, usecols=fields, chunksize=120000):
        # Parse offsets explicitly, including -06:00 outside the study quarter.
        keep = pd.Series(True, index=frame.index)
        for field in ("started_on", "completed_on"):
            utc = pd.to_datetime(frame[field], format="%Y-%m-%d %H:%M:%S%z",
                                 utc=True, errors="raise")
            if utc.isna().any():
                raise ValueError("Missing ride time: " + field)
            frame[field] = utc
            keep &= (utc >= START) & (utc < STOP)
        parts.append(frame.loc[keep].copy())
    rides = pd.concat(parts, ignore_index=True)
    if rides.empty:
        raise ValueError("No complete rides in Austin Q3 2016")
    return rides


def calculate_flow(rides, stations):
    points = []
    for side, field in [("start", "started_on"), ("end", "completed_on")]:
        part = rides[["rider_id", field, side+"_location_lat", side+"_location_long"]]
        points.append(part.set_axis(["rider", "instant", "poi_lat", "poi_lon"], axis=1))
    trace = pd.concat(points, ignore_index=True).dropna()
    trace = trace.merge(stations, on=["poi_lat", "poi_lon"], how="inner",
                        validate="many_to_one")
    trace = trace.sort_values(["rider", "instant"], kind="stable")
    cell = trace.row_id * COLS + trace.column_id
    previous = cell.groupby(trace.rider, sort=False).shift()
    changed = previous.notna() & (cell != previous)
    # Both flow channels use the timestamp of the new observation, as upstream.
    # Index the full UTC calendar, never enumerate only occupied groups.
    slots = HOURS.get_indexer(trace.loc[changed, "instant"].dt.floor("h"))
    if (slots < 0).any():
        raise ValueError("Transition outside quarter")
    values = np.zeros((ROWS*COLS, len(HOURS), 2), dtype=np.int64)
    for axis, locations in enumerate((cell, previous)):
        np.add.at(values[:, :, axis], (locations[changed].to_numpy(dtype=int), slots), 1)
    size = ROWS * COLS * len(HOURS)
    cells = np.repeat(np.arange(ROWS*COLS), len(HOURS))
    return pd.DataFrame({
        "dyna_id": np.arange(size), "type": "state",
        "time": np.tile(HOURS.strftime("%Y-%m-%dT%H:%M:%SZ"), ROWS*COLS),
        "row_id": cells // COLS, "column_id": cells % COLS,
        "inflow": values[:, :, 0].ravel().astype(float),
        "outflow": values[:, :, 1].ravel().astype(float),
    })


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--input", type=Path, default=Path(__file__).resolve().parent/"raw_data.zip")
    cli.add_argument("--output", type=Path, default=Path("AUSTINRIDE.zip"))
    args = cli.parse_args()
    if args.output.exists():
        cli.error("Choose a new --output, existing files are never overwritten")
    if args.input.suffix.lower() == ".zip":
        with ZipFile(args.input) as source, source.open(RAW) as csv_file:
            rides = read_rides(csv_file)
    else:
        rides = read_rides(args.input)
    points, geo = partition_to_grid(handle_point_geo(rides), ROWS, COLS)
    geo["coordinates"] = geo.coordinates.map(lambda polygon: np.asarray(polygon).tolist())
    flow = calculate_flow(rides, points)
    config = {"geo": gen_config_geo(), "grid": gen_config_grid(ROWS, COLS),
              "info": gen_config_info(NAME, 3600)}
    # Stable order and member timestamps for repeatable archive checks.
    payload = io.BytesIO()
    with ZipFile(payload, "w") as archive:
        for name, content in [
            (NAME+".geo", geo.to_csv(index=False, lineterminator="\n")),
            (NAME+".grid", flow.to_csv(index=False, lineterminator="\n")),
            ("config.json", json.dumps(config, ensure_ascii=False, indent=1)),
        ]:
            archive.writestr(ZipInfo("AUSTINRIDE/"+name), content.encode("utf-8"),
                             compress_type=ZIP_DEFLATED, compresslevel=6)
    with args.output.open("xb") as f:
        f.write(payload.getbuffer())
    print("Rides:", len(rides), "riders:", rides.rider_id.nunique(), "rows:", len(flow))
    print("UTC:", HOURS[0], "through", HOURS[-1], "flow:", flow.inflow.sum())
    print("Saved", args.output)


if __name__ == "__main__":
    main()
