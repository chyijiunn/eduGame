#!/usr/bin/env python3
"""Create optional georeferenced RGBA terrain imagery for an existing PBFScape city."""
import argparse, json, math, os, shutil, sys
from pathlib import Path
from convert_osm2world import readpath


def run(a):
    import numpy as np
    import rasterio as rio
    from rasterio.enums import ColorInterp, Resampling
    from rasterio.warp import reproject, transform_bounds
    from rasterio.transform import from_bounds
    from PIL import Image
    m=json.loads(a.manifest.read_text()); out=a.output.resolve(); stage=out.with_name(out.name+'.partial')
    if m.get('schema')!=1 or m.get('kind')!='sim-drive-tiles' or m.get('size') not in (250,500,1000): raise ValueError('需原城市 manifest.json')
    if out.exists() or stage.exists(): raise ValueError('輸出已存在，請改用空白資料夾')
    if not all(isinstance(v,str) and v.strip() and len(v)<=2000 for v in (a.source,a.attribution,a.license)): raise ValueError('必須提供來源、署名及使用授權')
    lat,lon=m['origin']['lat'],m['origin']['lon']; lm=111320*math.cos(math.radians(lat)); size=m['size']; cols,rows=m['cols'],m['rows']; n=a.pixels
    if not (isinstance(cols,int) and isinstance(rows,int) and cols>0 and rows>0 and cols*rows<=2500 and -85<lat<85 and abs(lon)<180 and 64<=n<=512): raise ValueError('範圍或貼圖像素無效')
    active=set(m.get("activeTiles",m.get("tiles",[f"{i}_{j}" for j in range(rows) for i in range(cols)]))); cell=size/5; x0=-cols*size/2; z0=-rows*size/2; items=[]
    stage.mkdir(parents=True)
    try:
        with rio.open(a.raster) as src:
            if not src.crs: raise ValueError('影像必須有 CRS；不可猜測位置')
            if any(t!='uint8' for t in src.dtypes): raise ValueError('僅支援 8-bit RGB/RGBA GeoTIFF；請先合法轉成可視色彩影像')
            ci=list(src.colorinterp)
            if not all(c in ci for c in (ColorInterp.red,ColorInterp.green,ColorInterp.blue)): raise ValueError('需明確 RGB 色彩波段（非單波段、多光譜或索引色）')
            bands=[ci.index(c)+1 for c in (ColorInterp.red,ColorInterp.green,ColorInterp.blue)]
            # GDAL dataset mask honors alpha, NoData and internal/external masks.
            # Windowed read avoids loading an entire city raster into memory. Warp a VRT per tile.
            from rasterio.vrt import WarpedVRT
            from rasterio.windows import from_bounds as win_bounds
            sb=transform_bounds(src.crs,'EPSG:4326',*src.bounds,densify_pts=21)
            if sb[0]>sb[2] or x0/lm+lon < -180 or -x0/lm+lon > 180: raise ValueError('暫不支援跨換日線影像')
            # A single aligned VRT makes adjacent tile pixel grids consistent, without materializing the full image.
            west,east=lon+x0/lm,lon-x0/lm; south,north=lat+z0/111195,lat-z0/111195
            transform=from_bounds(west,south,east,north,cols*5*n,rows*5*n)
            with WarpedVRT(src,crs='EPSG:4326',transform=transform,width=cols*5*n,height=rows*5*n,resampling=Resampling.bilinear,add_alpha=ColorInterp.alpha not in ci) as vrt:
                alpha=next((i+1 for i,c in enumerate(vrt.colorinterp) if c==ColorInterp.alpha),None)
                from rasterio.windows import Window
                for j in range(rows*5):
                    for i in range(cols*5):
                        if f"{i//5}_{j//5}" not in active: continue
                        x,z=x0+i*cell,z0+j*cell
                        w,s,e,t=lon+x/lm,lat+z/111195,lon+(x+cell)/lm,lat+(z+cell)/111195
                        if w>=sb[2] or e<=sb[0] or s>=sb[3] or t<=sb[1]:continue
                        win=Window(i*n,(rows*5-1-j)*n,n,n)
                        rgb=vrt.read(bands,window=win); mask=vrt.read(alpha,window=win) if alpha else vrt.dataset_mask(window=win)
                        if not np.any(mask):continue
                        rgba=np.concatenate((rgb,mask[None]),axis=0).transpose(1,2,0)
                        key=f'{i}_{j}'; name=key+'.png'; Image.fromarray(rgba,'RGBA').save(stage/name,optimize=False)
                        items.append({'key':key,'file':name,'coverage':float(np.count_nonzero(mask))/mask.size})
                        if len(items)%100==0:print(f'{len(items)} tiles',flush=True)
            if not items:raise ValueError('航照與城市無有效重疊；請核對 CRS、座標及 NoData')
        meta={'schema':'pbfscape-photomap/1','cityId':m['id'],'cityVersion':m['version'],'origin':m['origin'],'size':size,'cols':cols,'rows':rows,'cellSize':cell,'pixels':n,'source':a.source.strip(),'attribution':a.attribution.strip(),'license':a.license.strip(),'date':a.date.strip(),'resampling':'bilinear','tiles':items}
        (stage/'photomap.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2),encoding='utf-8')
        (stage/'LICENSE.txt').write_text(f'{a.source}\n{a.attribution}\n{a.license}\n影像日期: {a.date or "未提供"}\n經地理重採樣及裁切；每輸出像素 {cell/n:.4f} m，非原始解析度。\n',encoding='utf-8')
        stage.rename(out)
    except BaseException:
        shutil.rmtree(stage,ignore_errors=True);raise
    print(f'完成：{out}\n{len(items)} 區塊，{cell/n:.3f} m / 輸出像素；原城市未更動。')


def main():
    p=argparse.ArgumentParser(description=__doc__)
    for name in ('manifest','raster','output'):p.add_argument('--'+name,type=Path)
    for name in ('source','attribution','license','date'):p.add_argument('--'+name,default='')
    p.add_argument('--pixels',type=int,default=512);a=p.parse_args()
    if not any((a.manifest,a.raster,a.output)):
        a.manifest=readpath('拖入原城市 manifest.json：');a.raster=readpath('拖入合法取得的 RGB/RGBA GeoTIFF：');a.output=readpath('拖入輸出父資料夾：')/'photomap'
        a.source=input('影像來源名稱：');a.attribution=input('完整署名：');a.license=input('授權名稱／條款連結：');a.date=input('影像拍攝日期（未知留空）：');a.pixels=int(input('每區塊像素（64–512，預設 512）：').strip() or '512')
    if not all((a.manifest,a.raster,a.output)):p.error('需 manifest、raster、output')
    run(a)
if __name__=='__main__':
    try:main()
    except (ValueError,KeyError,OSError,ImportError,RuntimeError) as e:print('Photomap 匯入失敗：',e,file=sys.stderr);sys.exit(1)
