"""Multi_Graph_Demand, corrected local edition for LibCity. Python 3.10+, numpy, pandas.
Source: water-wbq/2019-ZJU_SummerResearch @ 0629695474b39e3d8ad4ca1d0056858e45d7fea5
Derived from LibCity/Bigscity-LibCity-Datasets/Multi_Graph_Demand.py.
Reads the archived raw_data.zip. No util.py or working-directory dependencies.
Demand columns and directed connections lack source IDs: ASSUME PointsID order,
retain both without permutation. No claim of externally verified sensor IDs.
"""
import argparse
from collections import Counter
import csv
from datetime import datetime
import io
import json
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

import numpy as np
import pandas as pd

NAME = "Multi_Graph_Demand"
RAW = "input/upstream/OriginalData/"
SRC = "input/Multi_Graph_Demand/"
N = 30
GRAPHS = ("connection", "distance", "similarity")


def check(ok, message):
    if not ok:
        raise ValueError(message)


def read_inputs(z):
    def read(path):
        with z.open(path) as f:
            return pd.read_csv(f, header=None)
    points = read(RAW+"30PointsID.csv")
    points.columns = ["point_id", "lat", "lon"]
    check(points.shape == (N, 3) and points.point_id.is_unique, "Invalid point IDs")
    check(points.lat.between(-90,90).all() and points.lon.between(-180,180).all(),
          "Expected source columns id, latitude, longitude")
    check(np.array_equal(points.values, read(SRC+"PointsID.csv").values), "ID order mismatch")
    adj = read(RAW+"30PointsConnection.csv").to_numpy()
    check(adj.shape == (N,N) and np.isin(adj,[0,1]).all(), "Invalid directed graph")
    check(np.array_equal(adj,read(SRC+"weight_adj.csv").values), "Connection mismatch")

    # Index counts by source ID before selecting ordered rows. Absent POIs get zeros.
    counts = {}
    ids = set(points.point_id)
    with z.open(RAW+"1129PointsPOI.csv") as f:
        for row in csv.reader(io.TextIOWrapper(f,encoding="utf-8-sig")):
            key = int(row[0])
            if key in ids:
                check(key not in counts, "Repeated source POI ID")
                counts[key] = Counter(row[1:])
    poi = pd.DataFrame([counts.get(key,{}) for key in points.point_id])
    poi = poi.fillna(0).astype("int64").sort_index(axis=1)
    check(poi.shape == (N,71), "Unexpected POI categories")
    with z.open(SRC+"poi_30.csv") as f:
        prior = pd.read_csv(f,index_col="id")
    check(prior.index.is_unique and set(prior.index)==ids, "POI ID set mismatch")
    check(np.array_equal(prior.loc[points.point_id,poi.columns].values,poi.values),
          "POI count mismatch")
    points["old_geo_id"] = prior.index.get_indexer(points.point_id)
    points["geo_id"] = np.arange(N)
    points["demand_column_0based"] = np.arange(N)
    points["demand_and_connection_order"] = "assumed_PointsID"

    # Use calendar dates encoded in the daily files. A missing day is NOT 288 zeros.
    days = sorted(p for p in z.namelist() if p.startswith(RAW+"30Points40DaysDemand/")
                  and p.endswith(".csv") and Path(p).stem.isdigit())
    check(len(set(days)) == len(days) == 40, "Expected 40 distinct days")
    clock, values = [], []
    for path in days:
        date = datetime.strptime(Path(path).stem,"%Y%m%d")
        x = read(path).to_numpy()
        check(x.shape == (288,N) and np.isfinite(x).all() and (x>=0).all()
              and np.array_equal(x,x.astype("int64")), "Bad daily data: "+path)
        values.append(x.astype("int64"))
        # No time-zone offset is provided. Keep the dataset wall clock; Z is a
        # LibCity label convention, not a recovered local-to-UTC conversion.
        clock.extend(pd.date_range(date,periods=288,freq="5min").strftime("%Y-%m-%dT%H:%M:%SZ"))
    demand = np.vstack(values)
    check(np.array_equal(demand,read(SRC+"data.csv").values), "Daily columns disagree with data.csv")
    return points, poi, adj, clock, demand


def build_graphs(points, poi, adj):
    lat, lon = np.radians(points[["lat","lon"]].to_numpy().T)
    hav = (np.sin((lat[:,None]-lat)/2)**2 +
           np.cos(lat[:,None])*np.cos(lat)*np.sin((lon[:,None]-lon)/2)**2)
    metres = 2 * 6378137.0 * np.arcsin(np.sqrt(np.clip(hav,0,1)))
    # Same Gaussian formula as LibCity, now calculated from corrected coordinates.
    distance = np.exp(-((metres/10000.0)**2)/0.1)
    distance[distance<0.5] = 0
    np.fill_diagonal(distance,0)
    v = poi.to_numpy(dtype=float)
    norm = np.linalg.norm(v,axis=1)
    denom = np.outer(norm,norm)
    sim = np.divide(v@v.T,denom,out=np.zeros_like(denom),where=denom>0)
    # Follow original cos_similarity.py: two empty vectors match, one empty does not.
    sim[np.outer(norm==0,norm==0)] = 1.0
    np.fill_diagonal(sim,1.0)
    return dict(connection=adj, distance=distance, similarity=np.clip(sim,0,1))


def config(graph):
    # Select one nonzero-edge view. No kernel, symmetry or extra loops at load time.
    return {"geo":{"including_types":["Point"],"Point":{}},
            "rel":{"including_types":["geo"],"geo":{graph:"num"}},
            "dyna":{"including_types":["state"],"state":{"entity_id":"geo_id","demand":"num"}},
            "info":{"data_col":["demand"],"data_files":[NAME],"geo_file":NAME,
                    "rel_file":NAME+"_"+graph,"weight_col":graph,"output_dim":1,
                    "time_intervals":300,"init_weight_inf_or_zero":"zero",
                    "set_weight_link_or_dist":"dist","calculate_weight_adj":False,
                    "weight_adj_epsilon":0.1}}


def convert(source, output, selected):
    with ZipFile(source) as z:
        pts, poi, adj, clock, demand = read_inputs(z)
    graphs = build_graphs(pts,poi,adj)
    geo = pd.DataFrame({"geo_id":pts.geo_id,"type":"Point",
                        "coordinates":[f"[{lon:.6f},{lat:.6f}]" for lat,lon in zip(pts.lat,pts.lon)]})
    geo = pd.concat([geo,poi],axis=1)
    dyna = pd.DataFrame({"dyna_id":np.arange(demand.size),"type":"state",
                         "time":np.tile(clock,N),"entity_id":np.repeat(np.arange(N),len(clock)),
                         "demand":demand.T.ravel()})
    rel = pd.DataFrame({"rel_id":np.arange(N*N),"type":"geo",
                        "origin_id":np.repeat(np.arange(N),N),"destination_id":np.tile(np.arange(N),N)})
    for g in ("distance","connection","similarity"):
        rel[g] = graphs[g].ravel()
    buf = io.BytesIO()
    with ZipFile(buf,"w") as out:
        def put(key, obj):
            content = (obj.to_csv(index=False,lineterminator="\n",float_format="%.16g")
                       if isinstance(obj,pd.DataFrame) else json.dumps(obj,indent=2)+"\n")
            out.writestr(ZipInfo(NAME+"/"+key),content.encode("utf-8"),
                         compress_type=ZIP_DEFLATED,compresslevel=6)
        put(NAME+".geo",geo)
        put(NAME+".dyna",dyna)
        put(NAME+".rel",rel)
        put("node_map.csv",pts[["geo_id","point_id","lat","lon","old_geo_id",
                               "demand_column_0based","demand_and_connection_order"]])
        for g in GRAPHS:
            view = rel.loc[rel[g]!=0,["rel_id","type","origin_id","destination_id",g]].copy()
            view["rel_id"] = np.arange(len(view))
            put(NAME+"_"+g+".rel",view)
            put("graphs/"+g+".json",config(g))
        put("config.json",config(selected))
    with output.open("xb") as f:
        f.write(buf.getvalue())
    print("rows:",len(dyna),"total:",int(demand.sum()),"nonzero:",
          {k:int(np.count_nonzero(v)) for k,v in graphs.items()},"default:",selected)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input",type=Path,default=Path(__file__).resolve().with_name("raw_data.zip"))
    parser.add_argument("--output",type=Path,default=Path(NAME+".zip"))
    parser.add_argument("--graph",choices=GRAPHS,default="connection",
                        help="Default graph in config.json. For all graphs use weighted mode.")
    args = parser.parse_args()
    if args.output.exists():
        parser.error("Output already exists; supply a new --output path")
    convert(args.input,args.output,args.graph)

