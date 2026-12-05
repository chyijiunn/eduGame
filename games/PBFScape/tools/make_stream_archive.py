#!/usr/bin/env python3
"""Create a SIM DRIVE PMTiles v3 (custom JSON payload, not a basemap) and smaller seed.
Usage: python3 tools/make_stream_archive.py CITY.zip --output DIR --cols 2 --rows 2
The seed must have the same parity as the full extent. No remote requests.
"""
import argparse, json, math, pathlib, struct, zipfile, hashlib, gzip, io

def js(o): return json.dumps(o,ensure_ascii=False,separators=(',',':')).encode()
def var(n):
    b=bytearray()
    while n>127: b.append((n&127)|128); n>>=7
    b.append(n);return bytes(b)
def directory(entries):
    out=bytearray(var(len(entries)));last=0
    for i,_,_ in entries: out+=var(i-last);last=i
    for _ in entries:out+=var(1)
    for _,_,n in entries:out+=var(n)
    end=-1
    for _,o,n in entries:out+=var(0 if o==end else o+1);end=o+n
    return bytes(out)
def hid(z,x,y):
    n=1<<z; d=0;s=n//2
    while s:
        rx=int(bool(x&s));ry=int(bool(y&s));d+=s*s*((3*rx)^ry)
        if not ry:
            if rx:x=n-1-x;y=n-1-y
            x,y=y,x
        s//=2
    return (4**z-1)//3+d
def box(m,x,y):
    s=m['size'];return ((x-m['cols']/2)*s,(y-m['rows']/2)*s,(x+1-m['cols']/2)*s,(y+1-m['rows']/2)*s)
def ll(m,x,y):
    o=m['origin'];return o['lat']+y/111195,o['lon']+x/(111320*math.cos(math.radians(o['lat'])))
def anchor(m,x,y):
    a,b,c,d=box(m,x,y);lat,lon=ll(m,(a+c)/2,(b+d)/2);n=1<<18
    return hid(18,math.floor((lon+180)/360*n),math.floor((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n))
def signature(m):return {k:m[k] for k in ('id','version','origin','size','cols','rows')}
def crop(g,b):
    if not g:return None
    old=g['bounds'];dx=(old['maxX']-old['minX'])/(g['nx']-1);dy=(old['maxZ']-old['minZ'])/(g['nz']-1)
    # Keep original raster lattice (may extend beyond requested rectangle).
    i=max(0,math.floor((b[0]-old['minX'])/dx+1e-8));j=max(0,math.floor((b[1]-old['minZ'])/dy+1e-8));k=min(g['nx']-1,math.ceil((b[2]-old['minX'])/dx-1e-8));l=min(g['nz']-1,math.ceil((b[3]-old['minZ'])/dy-1e-8))
    return {**g,'bounds':{'minX':old['minX']+i*dx,'maxX':old['minX']+k*dx,'minZ':old['minZ']+j*dy,'maxZ':old['minZ']+l*dy},'nx':k-i+1,'nz':l-j+1,'dx':dx,'dz':dy,'heights':[v for r in range(j,l+1) for v in g['heights'][r*g['nx']+i:r*g['nx']+k+1]]}
def run(path,out,cols,rows,alias=None,fmt="pmtiles"):
    out=pathlib.Path(out);out.mkdir(parents=True,exist_ok=True)
    with zipfile.ZipFile(path) as f:
        manifests=[n for n in f.namelist() if n.endswith('/manifest.json') and n.count('/')==1]
        if len(manifests)!=1:raise ValueError('需要單一城市 ZIP')
        prefix=manifests[0].rsplit('/',1)[0];m=json.loads(f.read(manifests[0]));oldcols=m['cols'];oldrows=m['rows']
        if not (0<cols<=oldcols and 0<rows<=oldrows and (oldcols-cols)%2==0 and (oldrows-rows)%2==0):raise ValueError('起始區塊數須小於等於原地圖，且各方向奇偶相同')
        if cols==oldcols and rows==oldrows:raise ValueError('起始區必須小於完整圖資')
        if abs(m['origin']['lat'])>=85 or m['size'] not in (250,500,1000):raise ValueError('不支援的範圍或分區')
        ox=(oldcols-cols)//2;oy=(oldrows-rows)//2; seed={**m,'cols':cols,'rows':rows,'version':m['version']+'-stream-'+str(cols)+'x'+str(rows),'tiles':[f'{x}_{y}' for y in range(rows) for x in range(cols)],'start':{'x':0,'z':0}}
        seed['id']=alias or (m['id']+'-stream');seed['name']=m['name']+'（動態）';
        if not __import__('re').fullmatch(r'[-_a-zA-Z0-9]+',seed['id']):raise ValueError('城市 ID 不合法')
        prefix=seed['id']; original_prefix=manifests[0].rsplit('/',1)[0]
        g=m.get('elevation'); b=box(seed,0,0);c=box(seed,cols-1,rows-1)
        if g:seed['elevation']=crop(g,(b[0],b[1],c[2],c[3]))
        # Stats from the full archive are not seed stats.
        seed.pop('stats',None);seed.pop('features',None)
        license=f.read(original_prefix+'/LICENSE.txt') if original_prefix+'/LICENSE.txt' in f.namelist() else b'OpenStreetMap contributors; ODbL 1.0 https://www.openstreetmap.org/copyright\n'
        tiles=[]; seedtiles={}; remote_json={}
        for y in range(oldrows):
            for x in range(oldcols):
                k=f'{x-ox}_{y-oy}';t=json.loads(f.read(f'{original_prefix}/tiles/{x}_{y}.json'))
                if t.get('key')!=f'{x}_{y}' or t.get('schema')!=1:raise ValueError('原區塊不合法')
                t['key']=k
                if 0<=x-ox<cols and 0<=y-oy<rows:seedtiles[k]=js(t);continue
                if g:t['elevation']=crop(g,box(m,x,y))
                payload=js(t)
                if len(payload)>8*1024*1024 or len(t['elements'])>25000:raise ValueError('單區超出遊戲上限 '+k)
                tiles.append((anchor(seed,x-ox,y-oy),gzip.compress(payload,mtime=0)))
                if fmt=='json':remote_json[k]=payload
        tiles.sort();ids=[x[0] for x in tiles]
        if len(set(ids))!=len(ids):raise ValueError('圖磚索引碰撞')
        entries=[];offset=0
        for i,p in tiles:entries.append((i,offset,len(p)));offset+=len(p)
        # root <= 16 KiB per PMTiles v3; split into leaf directories as needed.
        root=directory(entries);leaves=b''
        if len(root)>16257:
            r=[];chunks=[];off=0
            for j in range(0,len(entries),256):
                chunk=directory(entries[j:j+256]);r.append((entries[j][0],off,len(chunk)));chunks.append(chunk);off+=len(chunk)
            # root entries point to leaf, run length 0
            root=bytearray(var(len(r)));last=0
            for i,_,_ in r:root+=var(i-last);last=i
            for _ in r:root+=var(0)
            for _,_,n in r:root+=var(n)
            end=-1
            for _,o,n in r:root+=var(0 if o==end else o+1);end=o+n
            root=bytes(root);leaves=b''.join(chunks)
        if len(root)>16257:raise ValueError('PMTiles 根目錄過大')
        meta=js({'name':m['name'],'format':'sim-drive-json-v1','attribution':license.decode(errors='replace'),'seed':signature(seed),'coverage':{'minX':-ox,'maxX':oldcols-ox-1,'minZ':-oy,'maxZ':oldrows-oy-1},'anchorZoom':18,'elevationSource':g['source'] if g else None})
        header=bytearray(127);header[:8]=b'PMTiles\x03';mo=127+len(root);lo=mo+len(meta);to=lo+len(leaves)
        struct.pack_into('<11Q',header,8,127,len(root),mo,len(meta),lo,len(leaves),to,offset,len(entries),len(entries),len(entries));header[96:102]=bytes([1,1,2,0,18,18]);bb=box(m,0,0);cc=box(m,oldcols-1,oldrows-1);lat,lon=ll(m,bb[0],bb[1]);lat2,lon2=ll(m,cc[2],cc[3]);struct.pack_into('<4i',header,102,*[round(v*1e7) for v in (lon,lat,lon2,lat2)]);header[118]=18;struct.pack_into('<2i',header,119,round(m['origin']['lon']*1e7),round(m['origin']['lat']*1e7))
        archive=out/'expansion.pmtiles';
        with archive.open('wb') as a:
            for v in (header,root,meta,leaves):a.write(v)
            for _,p in tiles:a.write(p)
        with archive.open('rb') as f0:digest=hashlib.file_digest(f0,'sha256').hexdigest()[:16]
        cfg={'schema':1,'sources':[{**signature(seed),'type':'sd-pmtiles','url':'expansion.pmtiles','revision':digest,'authorized':True,'coverage':{'minX':-ox,'maxX':oldcols-ox-1,'minZ':-oy,'maxZ':oldrows-oy-1}}]}
        if fmt=='json':cfg['sources'][0].update(type='json',url='expansion/{key}.json')
        # Hosted seed ZIP includes archive and config, but normal game ZIP importer ignores sidecar; use hosted city.
        with zipfile.ZipFile(out/(seed['id']+'_tiles.zip'),'w',compression=zipfile.ZIP_DEFLATED) as z:
            z.writestr(prefix+'/manifest.json',js(seed));z.writestr(prefix+'/LICENSE.txt',license);z.writestr('catalog-entry.json',js({'id':seed['id'],'name':seed['name'],'manifest':prefix+'/manifest.json','version':seed['version']}))
            for k,v in seedtiles.items():z.writestr(f'{prefix}/tiles/{k}.json',v)
            z.writestr(prefix+'/expansion.json',js(cfg))
            if fmt=='pmtiles':z.write(archive,prefix+'/expansion.pmtiles')
            else:
                for k,v in remote_json.items():z.writestr(f'{prefix}/expansion/{k}.json',v)
        print(f'完成 {len(seedtiles)} 起始區 + {len(tiles)} 遠端區；{archive.stat().st_size:,} bytes。解壓後放入 cities/（另存備份）。')
        return out/(seed['id']+'_tiles.zip')
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('city');p.add_argument('--output',required=True);p.add_argument('--cols',type=int,required=True);p.add_argument('--rows',type=int,required=True);p.add_argument('--id');p.add_argument('--format',choices=['pmtiles','json'],default='pmtiles');a=p.parse_args();run(a.city,a.output,a.cols,a.rows,a.id,a.format)
