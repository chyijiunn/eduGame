#!/usr/bin/env python3
"""Optional offline bounded OSM2World conversion, requires osmium-tool and official OSM2World."""
import argparse, gzip, json, math, shutil, subprocess, tempfile, sys
from pathlib import Path
from types import SimpleNamespace
from convert_osm2world import convert,readpath
from partition_city_model import run

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--launcher',type=Path);p.add_argument('--source',type=Path);p.add_argument('--manifest',type=Path);p.add_argument('--output',type=Path);p.add_argument('--heap',default='4g');p.add_argument('--lod',type=int,choices=range(5),default=2);p.add_argument('--tile',action='append',help='例如 2_3，可重複；不指定則全部');a=p.parse_args()
    if not any([a.launcher,a.source,a.manifest,a.output]):
        a.launcher=readpath('拖入 OSM2World 啟動檔：');a.source=readpath('拖入原始 OSM / PBF：');a.manifest=readpath('拖入城市 manifest.json：');a.output=readpath('拖入輸出父資料夾：')/'visual';a.heap=input('Java Heap [4g]：').strip() or '4g';m0=json.loads(a.manifest.read_text());center=f"{m0['cols']//2}_{m0['rows']//2}";raw=input(f'測試分區（Enter={center}；ALL=全部）：').strip();a.tile=None if raw.upper()=='ALL' else [raw or center]
    if not all([a.launcher,a.source,a.manifest,a.output]):p.error('缺少必要路徑')
    if not shutil.which('osmium'):raise ValueError('需先安裝 osmium-tool（Mac: brew install osmium-tool）')
    m=json.loads(a.manifest.read_text());out=a.output.resolve();stage=out.with_name(out.name+'.partial')
    if out.exists() or stage.exists():raise ValueError('輸出已存在；請選新資料夾')
    if m.get('kind')!='sim-drive-tiles' or m['size'] not in (250,500,1000):raise ValueError('城市 manifest 格式錯誤')
    keys=a.tile or m['tiles'];size=m['size'];lat=m['origin']['lat'];lon=m['origin']['lon'];lm=111320*math.cos(math.radians(lat));merged=None
    stage.mkdir(parents=True)
    try:
        with tempfile.TemporaryDirectory(prefix='sd-batch-') as d:
            td=Path(d);source=a.source.resolve()
            if source.name.lower().endswith('.gz'):
                src=td/'input.osm'
                with gzip.open(source,'rb') as r,src.open('wb') as w:shutil.copyfileobj(r,w,1024*1024)
                source=src
            for key in keys:
                if key not in m['tiles']:raise ValueError('不存在的城市分區 '+key)
                x,z=map(int,key.split('_'));xmin=(x-m['cols']/2)*size;zmin=(z-m['rows']/2)*size;pad=50
                bbox=[lon+(xmin-pad)/lm,lat+(zmin-pad)/111195,lon+(xmin+size+pad)/lm,lat+(zmin+size+pad)/111195]
                work=td/'current';work.mkdir();piece=work/'tile.osm.pbf';obj=work/'model.obj';print(f'分區 {key}',flush=True)
                subprocess.run(['osmium','extract','-s','complete_ways','-b',','.join(map(str,bbox)),str(source),'-o',str(piece)],check=True)
                convert(a.launcher,piece,obj,'auto',a.heap,a.lod)
                try:run(SimpleNamespace(obj=obj,manifest=a.manifest,output=work/'visual',model_origin=None,north=None,vertical='ground-relative',y_offset=0,groups='',buildings_only=True,clip_tile=(x,z)))
                except ValueError as e:
                    if str(e).startswith('沒有落在城市範圍內'):print(f'略過 {key}：無符合建物篩選的三角面');shutil.rmtree(work);continue
                    raise
                vis=work/'visual';meta=json.loads((vis/'visual.json').read_text())
                if merged is None:merged={**meta,'cells':[],'triangles':0,'outside':0,'skippedFaces':0,'modelOrigin':None,'source':a.source.name,'registration':'approximate-local-metric-per-tile'}
                for c in meta['cells']:
                    for f in c['files']:
                        dest=stage/f['file']
                        if dest.exists():raise ValueError('重複視覺分區')
                        shutil.move(str(vis/f['file']),dest)
                merged['cells']+=meta['cells'];merged['triangles']+=meta['triangles'];merged['outside']+=meta['outside'];merged['skippedFaces']+=meta['skippedFaces'];shutil.rmtree(work)
        if not merged:raise ValueError('無模型')
        (stage/'visual.json').write_text(json.dumps(merged,ensure_ascii=False,indent=2));stage.rename(out)
        print('完成：',out)
    except BaseException:
        shutil.rmtree(stage,ignore_errors=True);raise
if __name__=='__main__':
    try:main()
    except (OSError,ValueError,subprocess.CalledProcessError) as e:print('分批轉換未完成：',e,file=sys.stderr);sys.exit(1)
