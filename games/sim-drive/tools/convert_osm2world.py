#!/usr/bin/env python3
"""Local OSM2World bridge. No network, no modification of city archives."""
from pathlib import Path
import argparse, hashlib, json, shlex, subprocess, sys

def readpath(prompt):
    raw=input(prompt).strip()
    if not raw: raise ValueError('未提供路徑')
    # Finder drag-and-drop paths are often escaped; accept literal paths too.
    p=Path(raw).expanduser()
    if p.exists(): return p
    parts=shlex.split(raw)
    return Path(parts[0] if len(parts)==1 else raw).expanduser()

def convert(launcher, source, output, cli='legacy'):
    launcher=launcher.expanduser().resolve(); source=source.expanduser().resolve(); output=output.expanduser().resolve()
    if not launcher.is_file(): raise ValueError('找不到 OSM2World 啟動檔')
    if not source.is_file() or not source.name.lower().endswith(('.osm','.osm.gz','.osm.bz2','.osm.pbf','.pbf')): raise ValueError('請使用 OSM / OSM.GZ / OSM.BZ2 / PBF 原始圖資')
    if output.suffix.lower() not in ('.obj','.glb'): raise ValueError('輸出限 OBJ 或 GLB')
    if output.exists() or output.with_suffix(output.suffix+'.source.json').exists(): raise ValueError('輸出或來源紀錄已存在，請選擇新檔名')
    output.parent.mkdir(parents=True,exist_ok=True)
    cmd= ['bash',str(launcher)] if launcher.suffix=='.sh' or launcher.suffix=='.command' else ['java','-jar',str(launcher)] if launcher.suffix=='.jar' else [str(launcher)]
    if cli=='modern': cmd+=['convert']
    cmd+=['-i',str(source),'-o',str(output)]
    print('執行本機轉換（大型圖資請先裁小範圍）：',flush=True)
    subprocess.run(cmd,cwd=launcher.parent,check=True)
    if not output.is_file() or not output.stat().st_size: raise ValueError('未找到有效輸出檔；若 OSM2World 設定為多檔 OBJ 請改為單一 OBJ 或 GLB')
    if output.suffix.lower()=='.glb':
        with output.open('rb') as f:
            h=f.read(12)
        if len(h)!=12 or h[:4]!=b'glTF' or int.from_bytes(h[4:8],'little')!=2 or int.from_bytes(h[8:12],'little')!=output.stat().st_size: raise ValueError('GLB 標頭或長度不符')
    digest=hashlib.sha256()
    with source.open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''): digest.update(chunk)
    meta={'schema':'sim-drive-model-experiment/1','generator':'OSM2World (user-installed)','source_file':source.name,'source_sha256':digest.hexdigest(),'model_file':output.name,'bytes':output.stat().st_size,'format':output.suffix[1:].upper(),'alignment':'unregistered','collision':False,'attribution':'© OpenStreetMap contributors; https://www.openstreetmap.org/copyright','license_note':'Preserve OSM ODbL attribution and applicable source/asset licenses. Verify the chosen OSM2World release and styles before redistribution.'}
    side=output.with_suffix(output.suffix+'.source.json')
    with side.open('x',encoding='utf-8') as f: json.dump(meta,f,ensure_ascii=False,indent=2)
    print(f'完成：{output}\n來源紀錄：{side}\nOBJ 可在 3D 模型實驗頁預覽；GLB 暫留下一階段。')
    return meta

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--launcher',type=Path);p.add_argument('--source',type=Path);p.add_argument('--output',type=Path);p.add_argument('--cli',choices=['legacy','modern'],default='legacy');a=p.parse_args()
    if any((a.launcher,a.source,a.output)):
        if not all((a.launcher,a.source,a.output)):p.error('必須同時指定 --launcher --source --output')
        convert(a.launcher,a.source,a.output,a.cli)
    else:
        print('請先從 https://osm2world.org/download/ 安裝官方 OSM2World 及所需 Java。\n建議從小範圍原始 OSM 測試。')
        launcher=readpath('拖入 OSM2World 啟動檔（.sh / .jar 或可執行檔）：');source=readpath('拖入原始 OSM / PBF：');folder=readpath('拖入輸出資料夾：')
        if not folder.is_dir():raise ValueError('輸出資料夾不存在')
        fmt=input('輸出格式 [1] OBJ 預覽（預設） [2] GLB：').strip();suffix='.glb' if fmt=='2' else '.obj';cli='modern' if input('CLI [1] 舊版 -i/-o（預設） [2] 新版 convert：').strip()=='2' else 'legacy'
        convert(launcher,source,folder/('osm2world_model'+suffix),cli)
if __name__=='__main__':
    try:main()
    except (ValueError,OSError,subprocess.CalledProcessError) as e:print('轉換未完成：',e,file=sys.stderr);sys.exit(1)
