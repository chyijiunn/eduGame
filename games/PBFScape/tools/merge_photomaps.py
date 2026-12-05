#!/usr/bin/env python3
"""Merge incremental Photomap ZIPs into a deployable city photomap/ directory.
No network; do not modify city PBF/model files. Identical grid and pixels required.
"""
import argparse, json, math, os, re, shutil, struct, tempfile, zipfile
from pathlib import Path

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('output',type=Path,help='目標 photomap/ 資料夾')
p.add_argument('zips',nargs='+',type=Path,help='輸出的一個或多個 Photomap ZIP')
p.add_argument('--replace-existing',action='store_true',help='允許同區塊覆蓋')
a=p.parse_args()
out=a.output.expanduser().absolute()
if out.name!='photomap':p.error('目標資料夾必須命名 photomap，避免覆蓋城市其他資料')
if out.is_symlink() or (out.exists() and not out.is_dir()):p.error('目標不可為連結或檔案')
out.parent.mkdir(parents=True,exist_ok=True)
fields=('schema','cityId','cityVersion','origin','size','cols','rows','cellSize','pixels')
meta=None; tiles={}; sources={k:[] for k in ('source','attribution','license','date')}

def read(m,fetch,tmp):
    global meta
    if m.get('schema')!='pbfscape-photomap/1' or not all(k in m for k in fields):raise ValueError('航照目錄格式無效')
    if not isinstance(m['pixels'],int) or not 64<=m['pixels']<=512 or not isinstance(m['cols'],int) or not isinstance(m['rows'],int) or not 1<=m['cols']*m['rows']<=2500 or m['cellSize']!=m['size']/5:raise ValueError('航照分區規格無效')
    if meta is None:meta={k:m[k] for k in fields}
    if any(meta[k]!=m[k] for k in fields):raise ValueError('城市、座標、版本或輸出像素不一致；不可混合部署')
    for k in sources:
        value=m.get(k,'')
        if not isinstance(value,str) or len(value)>2000 or (k!='date' and not value.strip()):raise ValueError('來源及授權資料缺漏')
        for entry in value.split(' · '):
            if entry and entry not in sources[k]:sources[k].append(entry)
    seen=set()
    for t in m['tiles']:
        key=t.get('key','');name=t.get('file','');coverage=t.get('coverage',0)
        if not re.fullmatch(r'\d+_\d+',key) or key in seen or name!=key+'.png' or not isinstance(coverage,(int,float)) or not math.isfinite(coverage) or not 0<coverage<=1:raise ValueError('分區目錄無效')
        i,j=map(int,key.split('_'));seen.add(key)
        if i>=m['cols']*5 or j>=m['rows']*5:raise ValueError('超出城市範圍')
        data=fetch(name)
        if len(data)>2000000 or len(data)<24 or data[:8]!=b'\x89PNG\r\n\x1a\n' or struct.unpack('>II',data[16:24])!=(m['pixels'],m['pixels']):raise ValueError('PNG 無效：'+name)
        dst=tmp/name
        if dst.exists() and dst.read_bytes()!=data and not a.replace_existing:raise ValueError('重複區塊有不同影像：'+key+'；確認後使用 --replace-existing')
        dst.write_bytes(data);tiles[key]={'key':key,'file':name,'coverage':coverage}

with tempfile.TemporaryDirectory(prefix='.photomap-merge-',dir=out.parent) as d:
    tmp=Path(d)/'photomap';tmp.mkdir()
    if out.exists():
        if not (out/'photomap.json').is_file():raise ValueError('目標非既有航照資料夾，拒絕覆蓋')
        read(json.loads((out/'photomap.json').read_text()),lambda n:(out/n).read_bytes(),tmp)
    for f in a.zips:
        with zipfile.ZipFile(f) as z:
            names=z.namelist();prefix='photomap/' if 'photomap/photomap.json' in names else ''
            if len(names)!=len(set(names)):raise ValueError('重複 ZIP 檔名')
            def fetch(n):
                info=z.getinfo(prefix+n)
                if info.file_size>(16000000 if n=='photomap.json' else 2000000):raise ValueError('檔案過大：'+n)
                return z.read(info)
            read(json.loads(fetch('photomap.json')),fetch,tmp)
    if not tiles:raise ValueError('無影像區塊')
    if (out.parent/'manifest.json').is_file():
        city=json.loads((out.parent/'manifest.json').read_text())
        pairs={'cityId':'id','cityVersion':'version','origin':'origin','size':'size','cols':'cols','rows':'rows'}
        if any(meta[k]!=city.get(v) for k,v in pairs.items()):raise ValueError('與目標城市 manifest.json 不符')
    for k,v in sources.items():
        meta[k]=' · '.join(v)
        if len(meta[k])>2000:raise ValueError('合併來源資料超出相容格式長度，請以單一來源重建')
    meta['resampling']='bilinear';meta['tiles']=sorted(tiles.values(),key=lambda t:tuple(map(int,t['key'].split('_'))))
    (tmp/'photomap.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2),encoding='utf-8')
    (tmp/'LICENSE.txt').write_text('\n'.join(meta[k] for k in ('source','attribution','license','date'))+'\n經 PBFScape 重投影、裁切及分區；保留各來源授權。\n',encoding='utf-8')
    backup=Path(d)/'previous'
    if out.exists():out.rename(backup)
    try:tmp.rename(out)
    except BaseException:
        if backup.exists():backup.rename(out)
        raise
print(f'完成 {len(tiles)} 個航照區塊：{out}')
