"""Non-official adapter: NYC Foursquare check-ins from SERM, NOT the 2012 TSMC release."""
from pathlib import Path as P
import pandas as pd,numpy as np,json,shutil
d='foursquare_serm';out=P('candidate')/d;out.mkdir(exist_ok=True,parents=True)
rows=[s.rstrip('\r\n').split('\x01') for s in open('input/tweets-cikm.txt',encoding='utf8')]
assert all(len(s)==9 for s in rows)
v=[s.rstrip('\r\n').split(',',4) for s in open('input/venues.txt',encoding='utf8')]
assert all(len(s)==5 for s in v)
venue={s[0]:s for s in v};assert len(venue)==len(v)
# As in author's decode_data_fs: only use events with an exact venue id match.
events=[(i,s[1],s[4],s[8]) for i,s in enumerate(rows) if s[8] in venue]
a=pd.DataFrame(events,columns=['dyna_id','user','time','poi'])
a['entity_id'],us=pd.factorize(a.user,sort=False)
a['location'],ps=pd.factorize(a.poi,sort=True)
a['time']=pd.to_datetime(a.time,format='%Y-%m-%d %H:%M:%S').dt.strftime('%Y-%m-%dT%H:%M:%SZ')
a['type']='trajectory'
a=a.sort_values(['time','dyna_id']).reset_index(drop=True)
a['dyna_id']=a.index
a[['dyna_id','type','time','entity_id','location']].to_csv(out/(d+'.dyna'),index=False)
pd.DataFrame({'usr_id':range(len(us))}).to_csv(out/(d+'.usr'),index=False)
geo=pd.DataFrame([(i,'Point',f'[{float(venue[p][2])},{float(venue[p][1])}]',venue[p][3].strip()) for i,p in enumerate(ps)],columns=['geo_id','type','coordinates','venue_category_name'])
geo.to_csv(out/(d+'.geo'),index=False)
conf={'geo':{'including_types':['Point'],'Point':{'venue_category_name':'enum'}},'usr':{'properties':{}},'dyna':{'including_types':['trajectory'],'trajectory':{'entity_id':'usr_id','location':'geo_id'}},'info':{'semantic_column':'venue_category_name','word_vector_file':'word_vec/glove.twitter.27B.50d.txt'}}
(out/'config.json').write_text(json.dumps(conf,indent=2))
shutil.copytree('input/word_vec',out/'word_vec',dirs_exist_ok=True)
z=dict(source=len(rows),users=len(set(s[1] for s in rows)),pois=len(set(s[8] for s in rows)),venue_file=len(venue),kept=len(a),kept_users=len(us),kept_pois=len(ps),categories=geo.venue_category_name.nunique(),first=a.time.iloc[0],last=a.time.iloc[-1],missing=int((geo.venue_category_name=='').sum()))
print(z);P('build.json').write_text(json.dumps(z))
