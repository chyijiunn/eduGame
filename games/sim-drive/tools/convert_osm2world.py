#!/usr/bin/env python3
"""Local OSM2World bridge. No network, no modification of city archives."""
from pathlib import Path
import argparse, hashlib, json, shlex, subprocess, sys, tempfile, gzip, bz2, shutil, os, re

def readpath(prompt):
    raw=input(prompt).strip()
    if not raw: raise ValueError('未提供路徑')
    # Finder drag-and-drop paths are often escaped; accept literal paths too.
    p=Path(raw).expanduser()
    if p.exists(): return p
    parts=shlex.split(raw)
    return Path(parts[0] if len(parts)==1 else raw).expanduser()

def recommended_heap():
    try:
        if sys.platform=='darwin':n=int(subprocess.check_output(['sysctl','-n','hw.memsize'],text=True))
        else:n=os.sysconf('SC_PHYS_PAGES')*os.sysconf('SC_PAGE_SIZE')
        return str(max(1,min(32,int(n/(2*1024**3)))))+'g'
    except (OSError,ValueError,subprocess.SubprocessError):return '2g'

def convert(launcher, source, output, cli='auto', heap=None, lod=None):
    launcher=launcher.expanduser().resolve(); source=source.expanduser().resolve(); output=output.expanduser().resolve()
    if not launcher.is_file(): raise ValueError('找不到 OSM2World 啟動檔')
    if not source.is_file() or not source.name.lower().endswith(('.osm','.osm.gz','.osm.bz2','.osm.pbf','.pbf')): raise ValueError('請使用 OSM / OSM.GZ / OSM.BZ2 / PBF 原始圖資')
    if output.suffix.lower() not in ('.obj','.glb'): raise ValueError('輸出限 OBJ 或 GLB')
    if output.exists() or output.with_suffix(output.suffix+'.source.json').exists(): raise ValueError('輸出或來源紀錄已存在，請選擇新檔名')
    output.parent.mkdir(parents=True,exist_ok=True)
    cmd= ['bash',str(launcher)] if launcher.suffix=='.sh' or launcher.suffix=='.command' else ['java','-jar',str(launcher)] if launcher.suffix=='.jar' else [str(launcher)]
    env=os.environ.copy()
    if heap=='auto':heap=recommended_heap()
    if heap:
        if not re.fullmatch(r'[1-9][0-9]*[gGmM]',heap):raise ValueError('Heap 格式例如 4g')
        env['JAVA_TOOL_OPTIONS']=(env.get('JAVA_TOOL_OPTIONS','')+' -Xmx'+heap).strip()
    if cli=='auto':
        try:
            helpout=subprocess.run(cmd+['convert','--help'],cwd=launcher.parent,env=env,capture_output=True,text=True,timeout=30)
            helptext=helpout.stdout+helpout.stderr
            cli='modern' if helpout.returncode==0 and re.search(r'(?im)^\s*usage:.*\bconvert\b',helptext) and 'falling back to legacy' not in helptext.lower() else 'legacy'
        except subprocess.TimeoutExpired:raise ValueError('CLI 偵測逾時；請手動指定新版或舊版')
    if cli=='modern':cmd+=['convert']
    # The official shell wrapper may split arguments. Stage paths without spaces.
    with tempfile.TemporaryDirectory(prefix='sd-o2w-',dir='/tmp') as d:
        td=Path(d);suffix='.osm' if source.name.lower().endswith(('.osm.gz','.osm.bz2','.osm')) else '.osm.pbf'
        inp=td/('input'+suffix); staged=td/'output';staged.mkdir();target=staged/output.name
        # Target filename also cannot contain whitespace for broken wrappers.
        target=staged/('model'+output.suffix)
        if source.name.lower().endswith(('.gz','.bz2')):
            opener=gzip.open if source.name.lower().endswith('.gz') else bz2.open
            print('解壓縮原始圖資至暫存區…',flush=True)
            with opener(source,'rb') as r,inp.open('wb') as w:shutil.copyfileobj(r,w,1024*1024)
        else:inp.symlink_to(source)
        args=cmd+['-i',str(inp),'-o',str(target)]
        if lod is not None:args+=['--lod',str(lod)]
        print(f'本機轉換：{cli} CLI，Java Heap {heap or "系統預設"}',flush=True)
        subprocess.run(args,cwd=launcher.parent,env=env,check=True)
        if not target.is_file() or not target.stat().st_size:raise ValueError('未找到有效模型輸出')
        if target.suffix=='.obj':
            with target.open(errors='replace') as f:
                if not any(line.startswith('f ') for line in f):raise ValueError('OBJ 沒有任何面')
        else:
            with target.open('rb') as f:h=f.read(12)
            if len(h)!=12 or h[:4]!=b'glTF' or int.from_bytes(h[4:8],'little')!=2 or int.from_bytes(h[8:12],'little')!=target.stat().st_size:raise ValueError('GLB 長度錯誤')
        # Keep generated material filenames intact; OBJ references are relative.
        for child in staged.iterdir():
            dest=output if child==target else output.parent/child.name
            if dest.exists():raise ValueError('輸出資料夾已有 '+dest.name+'，請使用空資料夾')
        for child in staged.iterdir():shutil.move(str(child),str(output if child==target else output.parent/child.name))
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
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--launcher',type=Path);p.add_argument('--source',type=Path);p.add_argument('--output',type=Path);p.add_argument('--cli',choices=['auto','legacy','modern'],default='auto');p.add_argument('--heap',default='auto');p.add_argument('--lod',type=int,choices=range(5));a=p.parse_args()
    if any((a.launcher,a.source,a.output)):
        if not all((a.launcher,a.source,a.output)):p.error('必須同時指定 --launcher --source --output')
        convert(a.launcher,a.source,a.output,a.cli,a.heap,a.lod)
    else:
        print('請先從 https://osm2world.org/download/ 安裝官方 OSM2World 及所需 Java。\n建議從小範圍原始 OSM 測試。')
        launcher=readpath('拖入 OSM2World 啟動檔（.sh / .jar 或可執行檔）：');source=readpath('拖入原始 OSM / PBF：');folder=readpath('拖入輸出資料夾：')
        if not folder.is_dir():raise ValueError('輸出資料夾不存在')
        fmt=input('輸出格式 [1] OBJ 預覽（預設） [2] GLB：').strip();suffix='.glb' if fmt=='2' else '.obj';cli={'1':'legacy','2':'modern'}.get(input('CLI [Enter] 自動 [1] 舊版 [2] 新版：').strip(),'auto');heap=input(f'Java Heap（例如 4g / 8g；Enter 建議 {recommended_heap()}）：').strip() or 'auto';lod=input('LOD [0–4]（Enter 使用官方預設）：').strip();lod=int(lod) if lod else None
        if lod is not None and lod not in range(5):raise ValueError('LOD 限 0–4')
        convert(launcher,source,folder/('osm2world_model'+suffix),cli,heap,lod)
if __name__=='__main__':
    try:main()
    except (ValueError,OSError,subprocess.CalledProcessError) as e:print('轉換未完成：',e,file=sys.stderr);sys.exit(1)
