"""Split a user's exported OSM JSON into deployable parts and update catalog locally.
Usage: python tools/pack_map.py path/to/osm.json tainan "台南市區" [--replace]
Never queries network or uploads. Requires Python 3.9+.
"""
import argparse, json, re, datetime
from pathlib import Path
p=argparse.ArgumentParser(description=__doc__);p.add_argument('source',type=Path);p.add_argument('id');p.add_argument('name');p.add_argument('--replace',action='store_true');args=p.parse_args()
if not re.fullmatch(r'[a-zA-Z0-9_-]+',args.id):p.error('id must use letters, digits, underscores or hyphens')
if args.source.stat().st_size>30_000_000:p.error('source exceeds 30 MB')
data=json.loads(args.source.read_text(encoding='utf-8-sig'))
if not isinstance(data,dict) or not isinstance(data.get('elements'),list) or data.get('remark'):p.error('requires complete Overpass JSON with elements')
if not all(isinstance(e,dict) and 'type' in e and 'id' in e for e in data['elements']):p.error('invalid elements')
if not any(e['type']=='way' and (e.get('tags') or {}).get('highway') for e in data['elements']):p.error('no road ways')
root=Path(__file__).resolve().parents[1]/'maps';folder=root/args.id;catalog_file=root/'catalog.json';catalog=json.loads(catalog_file.read_text());old=next((e for e in catalog['maps'] if e['id']==args.id),None)
# tainan initially has a placeholder entry; replacement is allowed if no existing data files.
if folder.exists() and any(folder.glob('*.json')) and (any((folder/f).exists() for f in ['osm.json','roads.json','buildings.json','facilities.json','other.json','metadata.json'])) and not args.replace:p.error('data already exists; use --replace after backup')
groups={k:[] for k in ('roads','buildings','facilities','other')}
for e in data['elements']:
 t=e.get('tags') or {}; kind=e['type']; key='roads' if kind=='way' and t.get('highway') else 'buildings' if kind=='way' and t.get('building') else 'facilities' if kind=='node' else 'other'; groups[key].append(e)
folder.mkdir(exist_ok=True)
parts=[]
for k,els in groups.items():
 name=k+'.json';(folder/name).write_text(json.dumps({'elements':els},ensure_ascii=False,separators=(',',':')),encoding='utf-8');parts.append(args.id+'/'+name)
meta={'name':args.name,'source':'OpenStreetMap contributors','license':'ODbL-1.0','source_url':'https://www.openstreetmap.org/copyright','packaged_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'original_metadata':{k:v for k,v in data.items() if k!='elements'},'counts':{k:len(v) for k,v in groups.items()},'terrain':'not included'}
(folder/'metadata.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2),encoding='utf-8')
entry={'id':args.id,'name':args.name,'parts':parts,'version':meta['packaged_at']};catalog['maps']=[e for e in catalog['maps'] if e['id']!=args.id]+[entry];catalog_file.write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');print('Created',folder,'; update catalog and all listed parts together. No network requests.')
