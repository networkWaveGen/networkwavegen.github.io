"""Local, NOT a LibCity release. Run from the extracted raw_data.zip root.
Only timestamps occurring exactly once are admissible; do not interpolate.
Weather/holiday are retained as historical covariates. No coordinates supplied.
"""
import numpy as np,pandas as pd,h5py,json
from pathlib import Path
root=Path('input/data/TaxiNYC')
name='NYCTAXI20140112_FLOW'
out=Path('output',name);out.mkdir(exist_ok=True,parents=True)
with h5py.File(root/'NYC14_Taxi_M16x8_T60_InOut.h5')as f:
 t=pd.to_datetime(f['date'][:].astype(str),format='%Y%m%d%H')
 h=f['data'][:]
assert h.shape==(len(t),2,16,8) and np.isfinite(h).all() and h.min()>=0
m=~t.duplicated(keep=False)
a=pd.DataFrame(h.reshape(len(t),-1)).groupby(t).nunique().max(axis=1)
print('raw,distinct,retained,conflicts:',len(t),len(t.unique()),sum(m),sum(a>1))
u=t[m];x=h[m]
assert u.is_monotonic_increasing and u.is_unique
stamp=u.strftime('%Y-%m-%dT%H:%M:%SZ')
idx=np.arange(128)
g=pd.DataFrame(dict(geo_id=idx,type='Polygon',coordinates='[]',row_id=idx//8,column_id=idx%8))
g.to_csv(out/(name+'.geo'),index=False)
ids=np.repeat(idx,len(u))
v=x.transpose(2,3,0,1).reshape(-1,2)
d=pd.DataFrame(dict(dyna_id=np.arange(len(ids)),type='state',time=np.tile(stamp,128),row_id=ids//8,column_id=ids%8,new_flow=v[:,0],end_flow=v[:,1]))
d.to_csv(out/(name+'.grid'),index=False)
e=pd.DataFrame(dict(ext_id=np.arange(len(u)),time=stamp))
holidays=set((root/'NY_Holiday.txt').read_text().split())
e['Holiday']=u.strftime('%Y%m%d').isin(holidays).astype(int)
with h5py.File(root/'NY_Meteorology.h5')as f:
 dates=f['date'][:].astype(str)
 ti=pd.Index(dates);assert ti.is_unique
 pos=ti.get_indexer([j.strftime('%Y%m%d')+'%02d'%(j.hour+1) for j in u])
 assert min(pos)>=0
 for k in range(13):e['Weather%d'%k]=f['Weather'][:][pos,k]
 for k in ('WindSpeed','Temperature'):e[k]=f[k][:][pos]
assert np.isfinite(e.iloc[:,2:].to_numpy()).all()
e.to_csv(out/(name+'.ext'),index=False)
info=dict(data_files=[name],geo_file=name,ext_file=name,data_col=['new_flow','end_flow'],ext_col=e.columns[2:].tolist(),output_dim=2,time_intervals=3600,calculate_weight_adj=False,init_weight_inf_or_zero='inf',set_weight_link_or_dist='dist',weight_adj_epsilon=.1)
cfg=dict(geo=dict(including_types=['Polygon'],Polygon=dict(row_id='num',column_id='num')),grid=dict(including_types=['state'],state=dict(row_id=16,column_id=8,new_flow='num',end_flow='num')),info=info)
(out/'config.json').write_text(json.dumps(cfg,indent=2))
points=np.split(u,np.where(np.diff(u)!=np.timedelta64(1,'h'))[0]+1)
print([(str(p[0]),str(p[-1]),len(p))for p in points])
print('sums',v.sum(0))
