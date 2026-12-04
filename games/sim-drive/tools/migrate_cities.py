#!/usr/bin/env python3
"""Copy legacy city data without overwriting files. Run before replacing maps/."""
import argparse,json,shutil
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('project',type=Path,help='existing sim_drive folder');a=p.parse_args();root=a.project.resolve();old=root/'maps';new=root/'cities';catalog=old/'catalog.json'
if not catalog.is_file(): raise SystemExit('找不到舊 maps/catalog.json，請手動備份城市。未修改任何資料。')
source=json.loads(catalog.read_text());dest=new/'catalog.json';target=json.loads(dest.read_text()) if dest.exists() else {'schema':1,'maps':[]}
if source.get('schema')!=1 or target.get('schema')!=1 or not isinstance(source.get('maps'),list) or not isinstance(target.get('maps'),list): raise SystemExit('城市目錄格式錯誤；未修改資料')
existing={e['id'] for e in target['maps']};todo=[]
for e in source['maps']:
 if e['id']=='stream_demo' or e['id'] in existing: continue
 paths=[e[k] for k in ('file','manifest') if k in e]+e.get('parts',[])
 if not paths: continue
 paths=[Path(s) for s in paths]
 if any(x.is_absolute() or '..' in x.parts or not (old/x).is_file() for x in paths): print('略過缺檔或不合法路徑:',e['id']);continue
 dirs={x.parts[0] for x in paths if len(x.parts)>1};files={x for x in paths if len(x.parts)==1}
 if any((new/x).exists() for x in [*dirs,*files]): print('略過目的地已有資料，請手動合併:',e['id']);continue
 todo.append((e,dirs,files));existing.add(e['id'])
for e,dirs,files in todo:
 if any((new/x).exists() for x in [*dirs,*files]): print('略過共用路徑衝突:',e['id']);continue
 new.mkdir(exist_ok=True)
 for d in dirs: shutil.copytree(old/d,new/d)
 for f in files: shutil.copy2(old/f,new/f)
 target['maps'].append(e);print('已複製:',e['id'])
if todo:
 tmp=dest.with_suffix('.tmp');tmp.write_text(json.dumps(target,ensure_ascii=False,indent=2)+'\n');tmp.replace(dest)
print('舊檔未刪除；請確認 cities/ 及目錄內容再更新。')
