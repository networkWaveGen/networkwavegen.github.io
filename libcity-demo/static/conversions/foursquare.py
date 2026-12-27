# link: https://sites.google.com/site/yangdingqi/home/foursquare-dataset
# Tokyo adaptation of LibCity/Bigscity-LibCity-Datasets@51e52a6.
# Run in a directory containing input/dataset_TSMC2014_TKY.txt.
# All four LibCity files are written to output/; no standard ZIP is needed.
import pandas as pd
from tqdm import tqdm
from datetime import datetime, timedelta
import os

raw_data = pd.read_csv('./input/dataset_TSMC2014_TKY.txt', sep='\t', header=None,
                       names=['User ID', 'Venue ID', 'Venue category ID', 'Venue category name', 'Latitude',
                              'Longitude', 'Timezone offset in minutes', 'UTC time'], encoding='ISO-8859-1')
output_folder = './output'
if not os.path.exists(output_folder):
    os.makedirs(output_folder)
# 先处理 geo
poi = raw_data.filter(items=['Venue ID', 'Latitude', 'Longitude'])
poi = poi.groupby('Venue ID').mean()
poi.reset_index(inplace=True)
poi['geo_id'] = poi.index

# 计算 coordinates
coordinates = []
for index, row in poi.iterrows():
    coordinates.append('[{},{}]'.format(row['Longitude'], row['Latitude']))

poi['coordinates'] = coordinates
poi['type'] = 'Point'
poi = poi.drop(['Latitude', 'Longitude'], axis=1)
category_info = raw_data.filter(items=['Venue ID','Venue category ID', 'Venue category name'])
category_info = category_info.rename(columns={'Venue category name': 'venue_category_name',
                                              'Venue category ID': 'venue_category_id'})
category_info = category_info.drop_duplicates(['Venue ID'])
poi = pd.merge(poi, category_info, on='Venue ID')
loc_hash2ID = poi.filter(items=['Venue ID', 'geo_id'])
poi = poi.reindex(columns=['geo_id', 'type', 'coordinates', 'venue_category_id', 'venue_category_name'])
poi.to_csv(output_folder + '/foursquare_tky.geo', index=False, lineterminator='\r\n')

# 处理 usr
user = pd.unique(raw_data['User ID'])
user = pd.DataFrame(user, columns=['User ID'])
user['usr_id'] = user.index

# 处理 dyna
dyna = raw_data.filter(items=['User ID', 'Venue ID', 'Timezone offset in minutes', 'UTC time'])
# Reproduce the two historical inner joins without depending on pandas'
# merge ordering. Group by first-seen venue, then first-seen user within
# that reordered stream. Stable ordering within groups preserves ties.
for key in ('Venue ID', 'User ID'):
    order = pd.factorize(dyna[key], sort=False)[0].argsort(kind='stable')
    dyna = dyna.iloc[order]
dyna = dyna.reset_index(drop=True)
dyna['geo_id'] = dyna['Venue ID'].map(loc_hash2ID.set_index('Venue ID')['geo_id'])
dyna['usr_id'] = dyna['User ID'].map(user.set_index('User ID')['usr_id'])


def parse_time(time_in, timezone_offset_in_minute=0):
    """
    Apply the recorded offset to the UTC check-in time.
    """
    date = datetime.strptime(time_in, '%a %b %d %H:%M:%S %z %Y')  # 这是 UTC 时间
    return date + timedelta(minutes=timezone_offset_in_minute)


new_time = []
for index, row in tqdm(dyna.iterrows()):
    date = parse_time(row['UTC time'], int(row['Timezone offset in minutes']))
    new_time.append(date.strftime('%Y-%m-%dT%H:%M:%SZ'))

dyna['time'] = new_time
dyna['type'] = 'trajectory'
dyna = dyna.rename(columns={'geo_id': 'location', 'usr_id': 'entity_id'})
dyna = dyna.sort_values(by='time', kind='quicksort')
dyna['dyna_id'] = dyna.index
dyna = dyna.reindex(columns=['dyna_id', 'type', 'time', 'entity_id', 'location'])
dyna.to_csv(output_folder + '/foursquare_tky.dyna', index=False, lineterminator='\r\n')

user = user.drop(['User ID'], axis=1)
user.to_csv(output_folder + '/foursquare_tky.usr', index=False, lineterminator='\r\n')

# Static LibCity metadata for the Tokyo check-in schema. Keep the platform
# layout including its inline type lists and CRLF endings for byte comparison.
config = """{
    "geo": {
        "including_types": ["Point"],
        "Point": {
            "venue_category_id": "enum",
            "venue_category_name": "enum"
        }
    },
    "usr": {
        "properties": {}
    },
    "dyna": {
        "including_types": ["trajectory"],
        "trajectory": {
            "entity_id": "usr_id",
            "location": "geo_id"
        }
    },
    "info": {
        "distance_upper": 30.0
    }
}
"""
with open(os.path.join(output_folder, 'config.json'), 'w',
          encoding='utf-8', newline='\r\n') as stream:
    stream.write(config)
