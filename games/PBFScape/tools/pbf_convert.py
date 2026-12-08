#!/usr/bin/env python3
"""Local PBFScape converter. PBF via Osmium; already-cropped OSM XML for offline fixtures.
No network, no writes into cities/, and no overwrite of existing output.
"""
import argparse, datetime, hashlib, json, math, os, re, shlex, shutil, subprocess, sys, tempfile, zipfile
from pathlib import Path
from xml.etree.ElementTree import iterparse
HERE=Path(__file__).resolve().parent
MAX_XML=650_000_000
MAX_JSON=350_000_000
FILTERS=['w/highway','w/building','w/building:part','w/waterway','w/natural=water,coastline,wood,grassland,scrub,wetland','w/landuse=forest,grass,meadow,recreation_ground,village_green','w/leisure=park','r/type=building,restriction','r/building','r/building:part','r/natural=water,wood,grassland,scrub,wetland','r/waterway=riverbank','r/landuse=forest,grass,meadow,recreation_ground,village_green','r/leisure=park','n/highway=traffic_signals,crossing,street_lamp,motorway_junction','n/natural=tree','n/ele']
FILTERS += [f'{kind}/{tag}' for kind in ('n','w','r') for tag in ('landuse=residential,commercial,retail,industrial,institutional','amenity=school,college,university,kindergarten,townhall,courthouse,police','office=government','tourism','shop','man_made=works')]

def bounds(lat,lon,size,cols,rows,pad=0):
    x=cols*size/2+pad; z=rows*size/2+pad; lm=111320*math.cos(math.radians(lat))
    return (lon-x/lm,lat-z/111195,lon+x/lm,lat+z/111195)

def xml_to_json(src,dst):
    if src.stat().st_size>MAX_XML: raise ValueError('擷取後 XML 超過 650 MB；請減少區塊數或選用較小區域。')
    # Ignore metadata such as user names; keep original node/way/relation IDs and all tags.
    count=0; root=None
    with dst.open('w',encoding='utf-8') as out:
        out.write('{"elements":[')
        for event,e in iterparse(src,events=('start','end')):
            if root is None:
                root=e
                if root.tag!='osm': raise ValueError('需要 OSM XML 格式')
            if event!='end' or e.tag not in ('node','way','relation'): continue
            obj={'type':e.tag,'id':int(e.attrib['id']),'tags':{c.attrib['k']:c.attrib['v'] for c in e if c.tag=='tag'}}
            if e.tag=='node': obj.update(lat=float(e.attrib['lat']),lon=float(e.attrib['lon']))
            elif e.tag=='way': obj['nodes']=[int(c.attrib['ref']) for c in e if c.tag=='nd']
            else: obj['members']=[{'type':c.attrib['type'],'ref':int(c.attrib['ref']),'role':c.get('role','')} for c in e if c.tag=='member']
            if count: out.write(',')
            out.write(json.dumps(obj,ensure_ascii=False,separators=(',',':'),allow_nan=False)); count+=1
            if count%10000==0 and out.tell()>MAX_JSON: raise ValueError('轉換 JSON 超過 350 MB；請縮小範圍。')
            root.remove(e); e.clear()
        out.write(']}')
    if not count or dst.stat().st_size>MAX_JSON: raise ValueError('原始資料為空或超過轉換上限')
    return count

def cmdline():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=Path);p.add_argument('--id',required=True);p.add_argument('--name',required=True)
    p.add_argument('--lat',type=float,required=True);p.add_argument('--lon',type=float,required=True)
    p.add_argument('--size',type=int,choices=[250,500,1000],default=500);p.add_argument('--cols',type=int,default=10);p.add_argument('--rows',type=int,default=10)
    p.add_argument('--output',type=Path,required=True,help='new output directory, never overwritten');p.add_argument('--elevation',type=Path,help='optional matching PBFScape elevation JSON');p.add_argument('--source-url',default='',help='optional source download URL');p.add_argument('--xml',action='store_true',help='already extracted OSM XML; no Osmium, no automatic cropping; coverage is caller responsibility');p.add_argument('--keep-json',action='store_true',help='also save raw JSON for map editor (80 MB limit)')
    return p.parse_args()

def interactive():
    print('PBFScape v0.88.5 ｜ PBF 離線圖資轉換\n請先下載 Geofabrik 的 .osm.pbf 檔。',flush=True)
    def ask(label,default=None):
        v=input(label+(f' [{default}]' if default is not None else '')+'：').strip(); return v or default
    def dragged(s):
        if not s: return None
        try:
            if not Path(s).expanduser().exists(): s=' '.join(shlex.split(s))
        except ValueError: pass
        return Path(s).expanduser()
    s=dragged(ask('將 PBF 檔拖到這裡，再按 Enter'))
    if not s: raise ValueError('未選取檔案')
    coords=ask('中心經緯度（緯度, 經度）','22.9927, 120.2045');lat,lon=map(float,re.split(r'[,，\s]+',coords))
    city=ask('資料夾 ID（英數字）','tainan_large');name=ask('城市顯示名稱',city);size=int(ask('區塊邊長（250/500/1000 公尺）','500'));cols=int(ask('東西區塊數','10'));rows=int(ask('南北區塊數','10'))
    elevation=dragged(ask('選用：拖入相同範圍的高程 JSON（直接 Enter 略過）'))
    output=Path.home()/'Downloads'/f'{city}_simdrive_{datetime.datetime.now().strftime("%Y%m%d_%H%M%S")}'
    elevation_status='將附高程' if elevation else '未附高程：平面'
    print(f'輸出：{output}\n範圍 {cols*size/1000:g} × {rows*size/1000:g} km。{elevation_status}。',flush=True)
    if ask('確定開始？輸入 y','n').lower()!='y': raise ValueError('已取消')
    return argparse.Namespace(source=Path(s),id=city,name=name,lat=lat,lon=lon,size=size,cols=cols,rows=rows,output=output,elevation=elevation,source_url='',xml=False,keep_json=False)

def run(a):
    if not re.fullmatch(r'[a-zA-Z0-9_-]{1,64}',a.id) or not a.name.strip(): raise ValueError('ID 須為 1–64 個英數字、- 或 _；名稱不可空白')
    if not (math.isfinite(a.lat) and math.isfinite(a.lon) and abs(a.lat)<=85 and abs(a.lon)<=179.9 and a.size in (250,500,1000) and 1<=a.cols<=50 and 1<=a.rows<=50 and a.cols*a.rows<=2500): raise ValueError('座標或分區範圍不合法')
    bbox=bounds(a.lat,a.lon,a.size,a.cols,a.rows,250)
    if bbox[0]<=-180 or bbox[2]>=180 or bbox[1]<=-85 or bbox[3]>=85: raise ValueError('範圍超出地方投影限制或跨換日線')
    src=a.source.expanduser().resolve(); out=a.output.expanduser().resolve()
    if not src.is_file(): raise ValueError('找不到來源檔案')
    if out.exists(): raise ValueError('輸出目錄已存在，不會覆寫；請使用新名稱')
    node=shutil.which('node'); osmium=shutil.which('osmium')
    if not node: raise ValueError('缺少 Node.js；Mac 可先執行 brew install node')
    if not a.xml and (not osmium or not src.name.lower().endswith('.pbf')): raise ValueError('需 .osm.pbf 與 Osmium Tool；Mac 可先執行 brew install osmium-tool node')
    if a.xml and src.suffix.lower() not in ('.osm','.xml'): raise ValueError('--xml 僅接受已擷取的 .osm 或 .xml')
    if a.elevation and a.elevation.stat().st_size>15_000_000: raise ValueError('高程檔超過 15 MB')
    # Protect installed site paths even if caller supplies them by mistake.
    if HERE.parent in out.parents: raise ValueError('請輸出至下載或文件資料夾，不要直接寫入遊戲目錄')
    out.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='.simdrive-',dir=out.parent) as temp:
        work=Path(temp); stage=work/'result';stage.mkdir(); raw=work/'raw.json'; xml=src
        if not a.xml:
            print('1/4 Osmium 擷取地區（250 m 緩衝，保留完整 way 與指定 relations）',flush=True)
            subset=work/'subset.osm.pbf'; filtered=work/'filtered.osm.pbf';xml=work/'filtered.osm'
            subprocess.run([osmium,'extract','-b',','.join(f'{v:.9f}' for v in bbox),'-s','smart','-S','types=multipolygon,restriction,building','-o',str(subset),str(src)],check=True)
            subprocess.run([osmium,'tags-filter',str(subset),*FILTERS,'-o',str(filtered)],check=True)
            subprocess.run([osmium,'cat',str(filtered),'-o',str(xml)],check=True)
        else: print('1/4 使用已擷取 XML（不驗證國家邊界覆蓋）',flush=True)
        print('2/4 轉換原始節點與關聯',flush=True); count=xml_to_json(xml,raw)
        # Unique version per conversion; source checksum for reproducibility. Never label a file as verified Geofabrik without evidence.
        with src.open('rb') as f:
            digest=hashlib.file_digest(f,'sha256').hexdigest() if hasattr(hashlib,'file_digest') else None
            if digest is None:
                h=hashlib.sha256()
                for chunk in iter(lambda:f.read(1024*1024),b''): h.update(chunk)
                digest=h.hexdigest()
        now=datetime.datetime.now(datetime.timezone.utc)
        provenance={'method':'osm-xml' if a.xml else 'pbf','filename':src.name,'sha256':digest,'sourceUrl':a.source_url or None,'convertedAt':now.isoformat(),'extraction':'pre-extracted XML' if a.xml else 'osmium smart + tags-filter','requestedBBox':bounds(a.lat,a.lon,a.size,a.cols,a.rows),'extractBBox':None if a.xml else bbox,'coverageVerified':False,'elements':count}
        opts=dict(lat=a.lat,lon=a.lon,size=a.size,cols=a.cols,rows=a.rows,id=a.id,name=a.name,version=now.strftime('%Y%m%dT%H%M%S')+'-'+digest[:8],source='OpenStreetMap',provenance=provenance)
        if a.elevation: opts['elevation']=json.loads(a.elevation.read_text())
        cfg=work/'config.json';cfg.write_text(json.dumps(opts,ensure_ascii=False))
        print('3/4 建立 PBFScape 分區（Node.js）',flush=True);subprocess.run([node,'--max-old-space-size=3072',str(HERE/'pbf_pack.cjs'),str(raw),str(cfg),str(stage)],check=True)
        report=json.loads((stage/'conversion-report.json').read_text()); print('4/4 建立部署目錄與 ZIP',flush=True)
        if a.keep_json:
            # Insert provenance without re-parsing or retaining a large data object.
            with (stage/'raw-osm.json').open('wb') as out_raw, raw.open('rb') as in_raw:
                if in_raw.read(1)!=b'{': raise ValueError('raw JSON 格式錯誤')
                out_raw.write(b'{"provenance":'+json.dumps(provenance,ensure_ascii=False).encode('utf-8')+b',')
                shutil.copyfileobj(in_raw,out_raw)
        # Existing browser importer limits both ZIP and uncompressed JSON to 160 MB and individual JSON to 30 MB.
        report['directZip']=False
        if report['jsonBytes']<158_000_000 and report['maxJsonBytes']<30_000_000:
            z=stage/f'{a.id}_tiles.zip'
            with zipfile.ZipFile(z,'w',compression=zipfile.ZIP_STORED,allowZip64=False) as archive:
                for f in sorted((stage/a.id).rglob('*')):
                    if f.is_file(): archive.write(f,f.relative_to(stage))
                archive.write(stage/'catalog-entry.json','catalog-entry.json')
            if z.stat().st_size>=160_000_000: z.unlink()
            else: report['directZip']=True
        report['warnings']=['來源範圍完整性未驗證；國界與長線跨區可能缺資料。','尚未驗證真實大型城市運行效能。']
        if not a.elevation: report['warnings'].append('未提供高程：平面模式。')
        if not report['directZip']: report['warnings'].append('超出遊戲直接匯入限制；請用城市部署目錄或縮小範圍。')
        (stage/'conversion-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
        if out.exists(): raise ValueError('輸出目錄已存在')
        stage.rename(out)
    print(f'完成：{out}\n{report["tiles"]} 區，其中 {report["nonempty"]} 區有資料；ZIP：{"有" if report["directZip"] else "超限，使用部署目錄"}',flush=True)
    return out

if __name__=='__main__':
    try: run(interactive() if len(sys.argv)==1 else cmdline())
    except (ValueError,OSError,subprocess.CalledProcessError,KeyboardInterrupt,EOFError) as e:
        print('未完成：'+str(e),file=sys.stderr);sys.exit(1)
