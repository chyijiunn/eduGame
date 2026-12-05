#!/usr/bin/env python3
"""Offline audit of PBFScape visual directory, no network or writes."""
import argparse, json, math, struct, re
from pathlib import Path
from collections import Counter

def audit(folder,city=None):
    m=json.loads((folder/'visual.json').read_text());result=Counter();issues=[];seen=set();textures={}
    if m.get('schema')!='sim-drive-visual/1':raise ValueError('visual schema 不符')
    if city:
        c=json.loads(city.read_text())
        if m.get('cityId')!=c.get('id') or m.get('cityVersion')!=c.get('version') or any(abs(m['origin'][k]-c['origin'][k])>1e-7 for k in ('lat','lon')):issues.append('城市 ID、版本、原點不符')
    for cell in m['cells']:
        if not 0<cell['triangles']<=250000:issues.append(f"{cell['key']}：分區超過瀏覽器 250,000 面限制")
        if sum(f['triangles'] for f in cell['files'])!=cell['triangles']:issues.append(f"{cell['key']}：面數不符")
        for f in cell['files']:
            name=f['file'];n=f['triangles'];tex=f.get('texture');result['files']+=1;result['faces']+=n
            try:
                if not re.fullmatch(r'\d+_\d+_\d+\.glb',name) or name in seen:raise ValueError('檔名錯誤／重複')
                seen.add(name);p=folder/name
                if p.stat().st_size>2500000:raise ValueError('GLB 超限')
                b=p.read_bytes();magic,ver,size,js,kind=struct.unpack_from('<4sIIII',b)
                if magic!=b'glTF' or ver!=2 or size!=len(b) or kind!=0x4e4f534a or js%4 or js>20000:raise ValueError('GLB 標頭錯誤')
                j=json.loads(b[20:20+js]);ln,kind=struct.unpack_from('<II',b,20+js);start=28+js;attrs=j['meshes'][0]['primitives'][0]['attributes'];fallback=attrs.get('_FALLBACK_COLOR')==3
                if j['asset']['generator'] not in ('PBFScape OBJ partitioner','SIM DRIVE OBJ partitioner') or kind!=0x004e4942 or start+ln!=len(b) or not 0<n<=(30000 if tex else 50000) or ln!=n*(84 if tex and fallback else 72 if tex else 48):raise ValueError('GLB subset 或長度不符')
                for index,offset,length,component,typ in [(0,0,n*36,5126,'VEC3'),(1,n*36,n*12,5121,'VEC4')]+([(2,n*48,n*24,5126,'VEC2')] if tex else [])+([(3,n*72,n*12,5121,'VEC4')] if fallback else []):
                    a=j['accessors'][index];v=j['bufferViews'][index];
                    if (a['count'],a['bufferView'],a['componentType'],a['type'],v['byteOffset'],v['byteLength'])!=(n*3,index,component,typ,offset,length):raise ValueError('accessor 或 bufferView 錯誤')
                if any(not math.isfinite(v[0]) or abs(v[0])>1e6 for v in struct.iter_unpack('<f',b[start:start+n*36])):raise ValueError('無效座標')
                if tex:
                    result['uv_faces']+=n;result['per_face_fallback' if fallback else 'legacy_fallback']+=n
                    if not re.fullmatch(r'tex_[a-f0-9]{24}\.jpg',tex) or j['images'][0]['uri']!=tex or attrs.get('TEXCOORD_0')!=2:raise ValueError('貼圖路徑或 UV 屬性不符')
                    if any(not math.isfinite(v[0]) or abs(v[0])>1e5 for v in struct.iter_unpack('<f',b[start+n*48:start+n*72])):raise ValueError('無效 UV')
                    if tex not in textures:
                        try:
                            from PIL import Image
                            tp=folder/tex
                            if tp.stat().st_size>2500000:raise ValueError('JPEG 檔案超限')
                            with Image.open(tp) as im:
                                if im.format!='JPEG' or max(im.size)>1024:raise ValueError('JPEG 格式／尺寸不符')
                                im.verify()
                            textures[tex]=True
                        except ImportError: textures[tex]=None;issues.append('未安裝 Pillow，不能驗證 JPEG 解碼')
                        except Exception as e: textures[tex]=False;issues.append(f'{tex}：{e}')
                    if textures[tex] is True:result['texture_verified_faces']+=n
                elif fallback:raise ValueError('無貼圖不應包含備援屬性')
            except Exception as e:issues.append(f'{name}：{e}')
    result['textures']=len(textures)
    return dict(result),issues

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('visual',type=Path);p.add_argument('--city',type=Path);a=p.parse_args();r,i=audit(a.visual,a.city);print(json.dumps({'counts':r,'issues':i},ensure_ascii=False,indent=2));raise SystemExit(1 if i else 0)
if __name__=='__main__':main()
