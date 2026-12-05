#!/usr/bin/env python3
"""PBFScape: resample a licensed, georeferenced terrain GeoTIFF into a NEW city.
Input must be DTM (not DSM), elevation metres, documented vertical datum.
Does not guess datum or use remote data. Original city is not changed.
"""
import argparse, json, math, re, shutil, sys, zipfile
from pathlib import Path
from convert_osm2world import readpath

def run(a):
    import numpy as np
    import rasterio as rio
    from rasterio.warp import reproject, Resampling
    from rasterio.transform import Affine
    manifest=a.manifest.resolve();m=json.loads(manifest.read_text());out=a.output.resolve()
    if m.get('kind')!='sim-drive-tiles' or m.get('size') not in (250,500,1000):raise ValueError('需城市 manifest.json')
    if not re.fullmatch(r'[-_a-zA-Z0-9]+',out.name) or out.name==m['id']:raise ValueError('新城市資料夾需使用不同 ID（英數、底線、連字號）')
    if out.exists() or out.with_name(out.name+'.partial').exists():raise ValueError('輸出已存在，請改名')
    if not a.datum.strip() or not a.attribution.strip() or not a.source.strip():raise ValueError('需提供資料來源、署名及垂直基準')
    if not math.isfinite(a.offset) or not 2<=a.spacing<=100:raise ValueError('間距需 2–100 m，偏移需為有限數值')
    lat,lon=m['origin']['lat'],m['origin']['lon'];lm=111320*math.cos(math.radians(lat));size=m['size'];cols=m['cols'];rows=m['rows']
    if not 1<=cols*rows<=2500 or not -85<lat<85:raise ValueError('城市範圍無效')
    w,h=cols*size,rows*size;spacing=a.spacing
    nx,nz=math.ceil(w/spacing)+1,math.ceil(h/spacing)+1
    while nx*nz>300000:
        spacing*=2;nx,nz=math.ceil(w/spacing)+1,math.ceil(h/spacing)+1
    dx,dz=w/(nx-1),h/(nz-1)
    # Pixel centers exactly coincide with PBFScape vertices, north -> south in raster.
    tr=Affine(dx/lm,0,lon-w/(2*lm)-dx/(2*lm),0,-dz/111195,lat+h/(2*111195)+dz/(2*111195))
    dst=np.full((nz,nx),np.nan,dtype='float64')
    with rio.open(a.raster) as src:
        if not src.crs or src.count!=1:raise ValueError('需有 CRS 的單波段 DTM GeoTIFF')
        if src.units[0] and src.units[0].lower() not in ('m','metre','meter','metres','meters'):raise ValueError('DTM 高程需為公尺')
        if src.scales[0]!=1 or src.offsets[0]!=0:raise ValueError('請先將 raster scale/offset 轉成實際高程')
        reproject(rio.band(src,1),dst,src_transform=src.transform,src_crs=src.crs,src_nodata=src.nodata,dst_transform=tr,dst_crs='EPSG:4326',dst_nodata=np.nan,resampling=Resampling.bilinear,init_dest_nodata=True)
    dst=dst[::-1]+a.offset
    if not np.isfinite(dst).all():raise ValueError('DTM 未完全覆蓋城市或有 NoData；請先補齊真實資料，不使用虛構高度')
    if dst.min()<-12000 or dst.max()>10000:raise ValueError('DTM 高程超出有效範圍')
    heights=np.round(dst,3);reference=float(heights[nz//2,nx//2])
    grid={'schema':1,'origin':m['origin'],'bounds':{'minX':-w/2,'maxX':w/2,'minZ':-h/2,'maxZ':h/2},'nx':nx,'nz':nz,'heights':heights.ravel().tolist(),'reference':reference,'source':a.source,'attribution':a.attribution,'verticalDatum':a.datum,'officialDTM':True,'resampling':'bilinear','verticalOffsetMetres':a.offset}
    stage=out.with_name(out.name+'.partial');stage.mkdir(parents=True)
    try:
        (stage/'tiles').mkdir()
        for key in m['tiles']:
            if not re.fullmatch(r'\d+_\d+',key):raise ValueError('無效分區鍵')
            shutil.copy2(manifest.parent/'tiles'/f'{key}.json',stage/'tiles'/f'{key}.json')
        m.update(id=out.name,name=m.get('name',m['id'])+' · DTM',version=m['version']+'-dtm885',elevation=grid)
        (stage/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,separators=(',',':')))
        entry={'id':m['id'],'name':m['name'],'manifest':f'{out.name}/manifest.json'}
        (stage/'catalog-entry.json').write_text(json.dumps(entry,ensure_ascii=False,indent=2))
        (stage/'DTM-SOURCE.txt').write_text(f'{a.source}\n{a.attribution}\nVertical datum: {a.datum}\nOffset: {a.offset} m\nReference: {reference} m\nGrid: {dx:.3f} x {dz:.3f} m\n')
        if (manifest.parent/'LICENSE.txt').is_file():shutil.copy2(manifest.parent/'LICENSE.txt',stage/'LICENSE.txt')
        stage.rename(out)
    except BaseException:
        shutil.rmtree(stage,ignore_errors=True);raise
    print(f'新城市：{out}\n{nx}×{nz}，基準高程 {reference} m。原城市未改動。請將 catalog-entry.json 合併至 cities/catalog.json；不沿用原 visual 或 expansion sidecar。')

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--manifest',type=Path);p.add_argument('--raster',type=Path);p.add_argument('--output',type=Path);p.add_argument('--source',default='');p.add_argument('--attribution',default='');p.add_argument('--datum',default='');p.add_argument('--offset',type=float,default=0);p.add_argument('--spacing',type=float,default=10);a=p.parse_args()
    if not any([a.manifest,a.raster,a.output]):
        a.manifest=readpath('拖入原城市 manifest.json：');a.raster=readpath('拖入已知高程基準的 DTM GeoTIFF：');folder=readpath('拖入輸出父資料夾：');a.output=folder/input('新城市 ID（例如 praha-dtm）：').strip();a.source=input('資料來源名稱：').strip();a.attribution=input('完整授權署名（依資料提供者）：').strip();a.datum=input('垂直高程基準（依資料文件）：').strip();a.offset=float(input('已知垂直偏移（m，預設 0）：').strip() or '0');a.spacing=float(input('取樣間距（m，預設 10）：').strip() or '10')
    if not all([a.manifest,a.raster,a.output]):p.error('需 manifest、raster、output')
    run(a)
if __name__=='__main__':
    try:main()
    except (ValueError,KeyError,OSError,ImportError) as e:print('DTM 匯入失敗：',e,file=sys.stderr);sys.exit(1)
