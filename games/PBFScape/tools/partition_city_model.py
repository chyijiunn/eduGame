#!/usr/bin/env python3
"""Disk-backed OBJ to georeferenced, bounded GLB visual cells for PBFScape."""
import argparse, json, math, mmap, os, re, struct, tempfile, sys, shutil, hashlib
from pathlib import Path
from collections import OrderedDict
from convert_osm2world import readpath
F=struct.Struct('<9f3B'); V=struct.Struct('<3d'); UV=struct.Struct('<2f'); N=50000; FT=struct.Struct("<9f3B6f")

def glb(path, records, textured=False):
    fmt=FT if textured else F; n=len(records)//fmt.size; pos=bytearray(); col=bytearray(); uv=bytearray(); fallback=bytearray(); lo=[math.inf]*3; hi=[-math.inf]*3
    for r in fmt.iter_unpack(records):
        for k in range(0,9,3):
            p=(r[k],r[k+1],-r[k+2]); pos.extend(struct.pack('<3f',*p)); col.extend(b'\xff\xff\xff\xff' if textured else bytes(r[9:12])+b'\xff')
            if textured:fallback.extend(bytes(r[9:12])+b"\xff")
            for i in range(3):lo[i]=min(lo[i],p[i]);hi[i]=max(hi[i],p[i])
        if textured:uv.extend(struct.pack("<6f",*(r[k] if k%2==0 else 1-r[k] for k in range(12,18))))
    data=pos+col+uv+fallback
    j={'asset':{'version':'2.0','generator':'PBFScape OBJ partitioner'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0}],'meshes':[{'primitives':[{'attributes':{'POSITION':0,'COLOR_0':1},'mode':4,'material':0}]}],'materials':[{'doubleSided':True,'pbrMetallicRoughness':{'metallicFactor':0,'roughnessFactor':1}}],'buffers':[{'byteLength':len(data)}],'bufferViews':[{'buffer':0,'byteOffset':0,'byteLength':len(pos),'target':34962},{'buffer':0,'byteOffset':len(pos),'byteLength':len(col),'target':34962}],'accessors':[{'bufferView':0,'componentType':5126,'count':n*3,'type':'VEC3','min':lo,'max':hi},{'bufferView':1,'componentType':5121,'normalized':True,'count':n*3,'type':'VEC4'}]}
    if textured:
        j['bufferViews'].append({'buffer':0,'byteOffset':len(pos)+len(col),'byteLength':len(uv),'target':34962});j['accessors'].append({'bufferView':2,'componentType':5126,'count':n*3,'type':'VEC2'});j['meshes'][0]['primitives'][0]['attributes']['TEXCOORD_0']=2;j['images']=[{'uri':textured}];j['samplers']=[{'wrapS':10497,'wrapT':10497}];j['textures']=[{'source':0,'sampler':0}];j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']={'index':0}
        j['bufferViews'].append({'buffer':0,'byteOffset':len(pos)+len(col)+len(uv),'byteLength':len(fallback),'target':34962});j['accessors'].append({'bufferView':3,'componentType':5121,'normalized':True,'count':n*3,'type':'VEC4'});j['meshes'][0]['primitives'][0]['attributes']['_FALLBACK_COLOR']=3
    h=json.dumps(j,separators=(',',':')).encode();h+=b' '*((-len(h))%4)
    with path.open('wb') as f:f.write(struct.pack('<4sIIII',b'glTF',2,12+8+len(h)+8+len(data),len(h),0x4e4f534a));f.write(h);f.write(struct.pack('<II',len(data),0x004e4942));f.write(data)
    return n

def run(a):
    obj=a.obj.resolve(); m=json.loads(a.manifest.read_text()); out=a.output.resolve()
    if m.get('kind')!='sim-drive-tiles' or m.get('size') not in (250,500,1000):raise ValueError('請選擇城市 manifest.json')
    if out.exists():raise ValueError('輸出資料夾已存在，請使用新名稱')
    origin=m['origin']; lat,lon=float(origin['lat']),float(origin['lon']); size=m['size']; cell=size/5
    if not all(math.isfinite(x) for x in (lat,lon,a.y_offset)) or not -85<lat<85:raise ValueError('座標或高度無效')
    building_only=bool(getattr(a,'buildings_only',False)); filter_pattern=a.groups or (r'(^|[ _])Building(?:Part|[0-9_ ]|$)' if building_only else ''); rx=re.compile(filter_pattern,re.I) if filter_pattern else None; colors={}; textures={}; bake=bool(getattr(a,'bake_colors',False)); textured=bool(getattr(a,'textures',False)); read_uv=bake or textured; header=''; libs=[]
    if read_uv:
        try:from PIL import Image
        except ImportError:raise ValueError('材質取樣需 Pillow，請使用 python3 -m pip install Pillow（建議虛擬環境），或取消 --bake-colors')
    texture_cache=OrderedDict(); missed=set(); sampled=0
    def texture_pixel(mat,uv):
        if mat not in textures or uv is None:return None
        path=textures[mat]
        if path in missed:return None
        if path not in texture_cache:
            try:
                with Image.open(path) as im:
                    if im.width*im.height>64_000_000:raise ValueError('texture too large')
                    im.thumbnail((2048,2048));texture_cache[path]=im.convert('RGB')
                while len(texture_cache)>4:texture_cache.popitem(last=False)[1].close()
            except (OSError,ValueError,Image.DecompressionBombError):
                missed.add(path);return None
        texture_cache.move_to_end(path);im=texture_cache[path];u,v=uv
        return im.getpixel((min(im.width-1,int((u%1)*im.width)),min(im.height-1,int(((1-v)%1)*im.height))))
    with obj.open('r',encoding='utf-8',errors='replace') as f:
        for i,line in enumerate(f):
            if i>2000:break
            if line.startswith('#'):header+=line
            if line.startswith('mtllib '):libs.append(line[7:].strip())
    for lib in libs:
        p=(obj.parent/lib).resolve()
        if obj.parent not in p.parents or not p.is_file():continue
        name=''
        with p.open(errors='replace') as f:
            for line in f:
                s=line.strip().split(maxsplit=1)
                if len(s)!=2:continue
                if s[0]=='newmtl':name=s[1]
                if s[0]=='Kd' and name:
                    try:colors[name]=tuple(round(max(0,min(1,float(v)))*255) for v in s[1].split()[:3])
                    except ValueError:pass
                if read_uv and s[0]=='map_Kd' and name:
                    # Plain texture paths only, relative to the MTL; no remote access or escaping source folder.
                    raw=s[1].strip().strip('\"'); tex=(p.parent/raw).resolve()
                    if not raw.startswith('-') and obj.parent in tex.parents and tex.is_file():textures[name]=tex
    match=re.search(r'Coordinate origin[^\n]*?lat\s+([-+\d.eE]+)\s*,\s*lon\s+([-+\d.eE]+)',header,re.I)
    north=re.search(r'North direction:\s*\(\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*\)',header,re.I)
    projected=bool(getattr(a,'source_crs',None)); transform=None
    if projected:
        if not (getattr(a,'attribution',None) or '').strip():raise ValueError('外部 CRS 模型須填寫真實來源與署名 --attribution')
        from pyproj import Transformer, CRS
        crs=CRS.from_user_input(a.source_crs)
        if not crs.is_projected and not crs.is_geographic:raise ValueError('需明確水平 CRS')
        tr=Transformer.from_crs(crs,'EPSG:4326',always_xy=True)
        if not getattr(a,'axis',None):raise ValueError('官方模型需明確 --axis')
        if a.vertical!='city-local':raise ValueError('官方模型需指定 city-local 及已知垂直基準偏移')
        if not getattr(a,'vertical_note','').strip():raise ValueError('請填寫 --vertical-note 說明高度基準與偏移')
        ox,oy=getattr(a,'xy_offset',None) or (0,0)
        def transform(p):
            e,n,h=(p[0],p[1],p[2]) if a.axis=='xyz-z-up' else (p[0],p[2],p[1]) if a.axis=='xzy-y-up-north' else (p[0],-p[2],p[1])
            lo,la=tr.transform(e+ox,n+oy,errcheck=True);return ((lo-lon)*111320*math.cos(math.radians(lat)),h+a.y_offset,(la-lat)*111195)
        olat,olon=lat,lon;sign=1
    elif a.model_origin: olat,olon=a.model_origin
    elif match:olat,olon=map(float,match.groups())
    else:raise ValueError('OBJ 未包含原點；請用 --model-origin LAT LON 指定已知原點，不能用城市中心猜測。')
    if projected:pass
    elif a.north:sign=1 if a.north=='positive-z' else -1
    elif north and abs(float(north[1]))<1e-5 and abs(float(north[2]))<1e-5 and abs(abs(float(north[3]))-1)<1e-5:sign=1 if float(north[3])>0 else -1
    else:raise ValueError('OBJ 北向缺失或非 Z 軸；請核實後用 --north positive-z / negative-z')
    if not all(math.isfinite(x) for x in (olat,olon)) or abs(olat)>85 or abs(olon)>180:raise ValueError('模型原點無效')
    # Approximate local metric registration; no claim of exact OSM2World projection.
    dx=(olon-lon)*111320*math.cos(math.radians(lat)); dz=(olat-lat)*111195
    sx=math.cos(math.radians(lat))/math.cos(math.radians(olat)); print(f'模型原點 {olat}, {olon}；北向 Z {sign:+d}；城市偏移 {dx:.2f}, {dz:.2f} m',flush=True)
    with tempfile.TemporaryDirectory(prefix='sd-model-') as td:
        temp=Path(td); vf=temp/'vertices.bin'; uvf=temp/'uv.bin'; count=0; uvcount=0
        with obj.open(errors='replace') as f,vf.open('wb') as w,uvf.open('wb') as uvw:
            for line in f:
                if line.startswith('v '):
                    p=tuple(map(float,line.split()[1:4]));
                    if len(p)!=3 or not all(map(math.isfinite,p)):raise ValueError('OBJ 頂點錯誤')
                    q=transform(p) if transform else (p[0]*sx+dx,p[1]+a.y_offset,p[2]*sign+dz)
                    if not all(math.isfinite(x) and abs(x)<1e7 for x in q):raise ValueError("轉換後座標超出合理範圍")
                    w.write(V.pack(*q));count+=1
                elif read_uv and line.startswith('vt '):
                    try:uv=tuple(map(float,line.split()[1:3]))
                    except ValueError:uv=()
                    uvw.write(UV.pack(*uv) if len(uv)==2 and all(math.isfinite(x) and abs(x)<=1e5-1 for x in uv) else UV.pack(float('nan'),float('nan')));uvcount+=1
        if not count:raise ValueError('無 OBJ 頂點')
        print(f'頂點 {count:,}；開始分區',flush=True)
        handles=OrderedDict(); counts={}; tex_ids={}; tex_paths={}; tex_counts={}; group=''; objgroup=''; mat=''; seen=0; skipped=0; outside=0; degenerate=0; nv=0; nu=0
        def emit(k,r):
            if k not in handles:
                if len(handles)>=32:handles.popitem(last=False)[1].close()
                handles[k]=(temp/(k+'.bin')).open('ab')
            handles.move_to_end(k);handles[k].write(r);counts[k]=counts.get(k,0)+1
        with vf.open('rb') as vv, mmap.mmap(vv.fileno(),0,access=mmap.ACCESS_READ) as mm,obj.open(errors='replace') as f,uvf.open('rb') as uu:
            um=mmap.mmap(uu.fileno(),0,access=mmap.ACCESS_READ) if uvcount else None
            try:
                for line in f:
                    if line.startswith('v '):nv+=1;continue
                    if read_uv and line.startswith('vt '):nu+=1;continue
                    if line.startswith('o '):objgroup=line[2:].strip();continue
                    if line.startswith('g '):group=line[2:].strip();continue
                    if line.startswith('usemtl '):mat=line[7:].strip();continue
                    if not line.startswith('f '):continue
                    if rx and not rx.search(objgroup+' '+group+' '+mat):skipped+=1;continue
                    tokens=[t.split('/') for t in line.split()[1:]];ids=[int(t[0]) for t in tokens]
                    uvs=[]
                    if um is not None and mat in textures:
                        for t in tokens:
                            try:
                                j=int(t[1]);j=j-1 if j>0 else nu+j if j<0 else -1;q=UV.unpack_from(um,j*UV.size) if 0<=j<uvcount else None;uvs.append(q if q is not None and all(math.isfinite(x) for x in q) else None)
                            except (ValueError,IndexError):uvs.append(None)
                    if len(ids)<3:continue
                    pts=[]
                    for i in ids:
                        idx=i-1 if i>0 else nv+i
                        if not i or not 0<=idx<count:raise ValueError('OBJ 面索引不合法')
                        pts.append(V.unpack_from(mm,idx*V.size))
                    color=colors.get(mat,(171,174,169));color=color if len(color)==3 else (171,174,169)
                    for i in range(1,len(pts)-1):
                        tri=(pts[0],pts[i],pts[i+1]);u=tuple(tri[1][j]-tri[0][j] for j in range(3));w=tuple(tri[2][j]-tri[0][j] for j in range(3));cross=(u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]);
                        if sum(c*c for c in cross)<1e-16:degenerate+=1;continue
                        x=sum(p[0] for p in tri)/3;z=sum(p[2] for p in tri)/3
                        tx=math.floor(x/size+m['cols']/2);tz=math.floor(z/size+m['rows']/2)
                        if not (0<=tx<m['cols'] and 0<=tz<m['rows']) or (getattr(a,'clip_tile',None) is not None and (tx,tz)!=tuple(a.clip_tile)):outside+=1;continue
                        ix=math.floor((x+(m['cols']*size/2))/cell);iz=math.floor((z+(m['rows']*size/2))/cell)
                        k=f'{ix}_{iz}';facecolor=color;pix=None
                        if uvs and all(uvs[j] is not None for j in (0,i,i+1)):
                            uv=tuple(sum(uvs[j][d] for j in (0,i,i+1))/3 for d in (0,1));pix=texture_pixel(mat,uv)
                            if pix is not None:facecolor=pix;sampled+=1
                        tex=None
                        if textured and uvs and all(uvs[j] is not None for j in (0,i,i+1)) and pix is not None:
                            path=textures[mat]
                            if path not in tex_ids:
                                if len(tex_ids)<256:
                                    name='tex_'+hashlib.sha256(str(path).encode()).hexdigest()[:24]+'.jpg';tex_ids[path]=name;tex_paths[name]=path
                            tex=tex_ids.get(path)
                        if tex:
                            # Keep original UVs (including repetitions); one shared JPEG per material image.
                            key=k+'__'+tex;emit(key,FT.pack(*(v for p in tri for v in p),*facecolor,*(v for j in (0,i,i+1) for v in uvs[j])));tex_counts[key]=tex
                        else:emit(k,F.pack(*(v for p in tri for v in p),*facecolor))
                        seen+=1
                        if seen%1000000==0:print(f'{seen:,} triangles',flush=True)
            finally:
                for h in handles.values():h.close()
                if um is not None:um.close()
                for image in texture_cache.values():image.close()
        if not seen:raise ValueError('沒有落在城市範圍內的三角形；請檢查原點及群組，或改選全部模型')
        stage=out.with_name(out.name+'.partial');stage.mkdir(parents=True,exist_ok=False)
        try:
            entries_by_key={}; used_textures=set()
            for k,n in sorted(counts.items()):
                cellkey=k.split('__')[0];ix,iz=map(int,cellkey.split('_'));entry=entries_by_key.setdefault(cellkey,{'key':cellkey,'x':(ix+.5)*cell-m['cols']*size/2,'z':(iz+.5)*cell-m['rows']*size/2,'triangles':0,'files':[]});files=entry['files'];tex=tex_counts.get(k);fmt=FT if tex else F
                with (temp/(k+'.bin')).open('rb') as f:
                    i=len(files)
                    while True:
                        data=f.read((28000 if tex else N)*fmt.size)
                        if not data:break
                        name=f'{cellkey}_{i}.glb';num=glb(stage/name,data,tex);rec={'file':name,'triangles':num}
                        if tex:rec['texture']=tex;rec['fallbackColor']=list(FT.unpack_from(data)[9:12]);used_textures.add(tex)
                        files.append(rec);entry['triangles']+=num;i+=1
            for name in sorted(used_textures):
                with Image.open(tex_paths[name]) as im:
                    im.thumbnail((512,512));im.convert('RGB').save(stage/name,'JPEG',quality=80,optimize=True)
            entries=list(entries_by_key.values())
            meta={'schema':'sim-drive-visual/1','cityId':m['id'],'cityVersion':m['version'],'origin':origin,'cellSize':cell,'modelOrigin':{'lat':olat,'lon':olon},'northSign':sign,'vertical':a.vertical,'yOffset':a.y_offset,'registration':'projected-to-WGS84-city-local' if projected else 'approximate-local-metric','filter':filter_pattern,'buildingOnly':building_only, 'triangles':seen,'materialMode':'shared-uv-jpeg' if textured else 'texture-centroid-color' if bake else 'diffuse-color','textureSampledFaces':sampled,'outside':outside,'skippedFaces':skipped,'degenerate':degenerate,'cells':entries,'source':obj.name,'sourceCRS':getattr(a,'source_crs',None),'verticalNote':getattr(a,'vertical_note',''),'textureCount':len(used_textures),'fallbackMode':'per-face-attribute' if textured else 'vertex-color','attribution':getattr(a,'attribution',None) or '© OpenStreetMap contributors; OSM2World; verify source and material licenses before redistribution'}
            (stage/'visual.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2));stage.rename(out)
        except BaseException:
            shutil.rmtree(stage,ignore_errors=True);raise
    print(f'完成：{out}\n{seen:,} triangles / {len(entries)} cells；範圍外 {outside:,}；略過面 {skipped:,}')

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--obj',type=Path);p.add_argument('--manifest',type=Path);p.add_argument('--output',type=Path);p.add_argument('--model-origin',nargs=2,type=float);p.add_argument('--north',choices=['positive-z','negative-z']);p.add_argument('--vertical',choices=['ground-relative','city-local'],default='ground-relative');p.add_argument('--y-offset',type=float,default=0);p.add_argument('--groups',default='');p.add_argument('--bake-colors',action='store_true',help='選用 Pillow 將 map_Kd 貼圖取樣為每個三角面的顏色（不是照片貼圖）');p.add_argument('--buildings-only',action='store_true',help='依 Building/BuildingPart OBJ 群組篩選');p.add_argument('--clip-tile',nargs=2,type=int,help='僅保留指定城市分區內的三角形中心')
    p.add_argument('--textures',action='store_true');p.add_argument('--source-crs');p.add_argument('--axis',choices=['xyz-z-up','xzy-y-up-north','xzy-y-up-south']);p.add_argument('--xy-offset',nargs=2,type=float);p.add_argument('--vertical-note',default='');p.add_argument('--attribution');a=p.parse_args()
    if not any([a.obj,a.manifest,a.output]):
        a.obj=readpath('拖入已生成 OBJ：');a.manifest=readpath('拖入原城市 manifest.json：');folder=readpath('拖入輸出父資料夾：');a.output=folder/'visual';choice=input('模型 [1] 只保留建築（建議） [2] 全部模型：').strip();a.buildings_only=choice!='2';mode=input('材質 [1] 原色（預設） [2] 色彩取樣 [3] UV 照片貼圖（2/3 需 Pillow）：').strip();a.bake_colors=mode=='2';a.textures=mode=='3';print('地面相對高度；需在遊戲中人工確認配準。')
    if not all([a.obj,a.manifest,a.output]):p.error('必須提供 OBJ、manifest 和 output')
    if a.source_crs and not a.attribution:raise ValueError('官方圖資需提供 --attribution（依來源授權）')
    run(a)
if __name__=='__main__':
    try:main()
    except (OSError,ValueError,KeyError) as e:print('分區失敗：',e,file=sys.stderr);sys.exit(1)
