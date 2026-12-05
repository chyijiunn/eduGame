#!/usr/bin/env python3
"""Create optional bounded gzip sidecars for PBFScape GLBs, preserving original GLBs."""
import argparse, gzip, json, os, re, tempfile
from pathlib import Path

def run(directory):
    path=directory/'visual.json'
    m=json.loads(path.read_text())
    if m.get('schema')!='sim-drive-visual/1': raise ValueError('不是 PBFScape visual.json')
    count=before=after=0
    for c in m['cells']:
        for f in c['files']:
            name=f['file']
            if not re.fullmatch(r'\d+_\d+_\d+\.glb',name): raise ValueError('無效 GLB 名稱')
            src=directory/name
            if src.is_symlink() or src.stat().st_size>2500000: raise ValueError('GLB 超出預算或是連結')
            data=src.read_bytes()
            if data[:4]!=b'glTF': raise ValueError('GLB 標頭無效')
            zipped=gzip.compress(data,compresslevel=6,mtime=0)
            if len(zipped)>=len(data)*.95:
                f.pop('gzip',None); continue
            dest=directory/(name+'.gz')
            if dest.is_symlink(): raise ValueError('拒絕覆蓋連結')
            fd,tmp=tempfile.mkstemp(dir=directory)
            try:
                with os.fdopen(fd,'wb') as out:out.write(zipped)
                os.replace(tmp,dest)
            finally:
                if os.path.exists(tmp):os.unlink(tmp)
            f['gzip']=name+'.gz';count+=1;before+=len(data);after+=len(zipped)
    fd,tmp=tempfile.mkstemp(dir=directory)
    try:
        with os.fdopen(fd,'w',encoding='utf8') as out:json.dump(m,out,ensure_ascii=False,indent=2)
        os.replace(tmp,path)
    finally:
        if os.path.exists(tmp):os.unlink(tmp)
    print(f'{count} gzip sidecars: {before:,} → {after:,} bytes (original GLBs retained)')
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('visual',type=Path);run(p.parse_args().visual.resolve())
