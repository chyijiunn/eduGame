#!/usr/bin/env python3
"""Explicitly selected city-local PBFScape GLBs -> local collision JSON, never a full city scan."""
import argparse,json,math,struct
from pathlib import Path

def glb_positions(p,n,texture):
    if p.stat().st_size>2500000:raise ValueError('GLB 太大')
    b=p.read_bytes();magic,ver,length,js,typ=struct.unpack_from('<4sIIII',b)
    if magic!=b'glTF' or ver!=2 or length!=len(b) or typ!=0x4e4f534a or js>20000 or js%4:raise ValueError('GLB 格式不符')
    j=json.loads(b[20:20+js]);ln,kind=struct.unpack_from('<II',b,20+js);start=28+js
    a=j['accessors'][0];v=j['bufferViews'][0];prim=j['meshes'][0]['primitives'][0];
    if kind!=0x004e4942 or ln+start!=len(b) or j['asset']['generator'] not in ('PBFScape OBJ partitioner','SIM DRIVE OBJ partitioner') or a['count']!=n*3 or a['componentType']!=5126 or a['type']!='VEC3' or a['bufferView']!=0 or v['byteOffset']!=0 or v['byteLength']!=n*36 or prim['attributes']['POSITION']!=0 or 'indices' in prim or prim.get('mode',4)!=4:raise ValueError('非本工具生成的 GLB')
    return struct.iter_unpack('<9f',b[start:start+n*36])

def convert(visual,files,kind,note,credit,output):
    m=json.loads(visual.read_text());base=visual.parent.resolve()
    if m.get('schema')!='sim-drive-visual/1' or m.get('vertical')!='city-local':raise ValueError('必須為已核對絕對基準、city-local 的 visual.json；不可使用 ground-relative')
    if not note.strip() or not credit.strip() or len(note)>2000 or len(credit)>2000:raise ValueError('需要完整高度基準及署名')
    entries={f['file']:f for c in m['cells'] for f in c['files']};result=[];total=0;skipped=0
    for f in files:
        p=f.resolve()
        if p.parent!=base or p.name not in entries:raise ValueError('GLB 不屬於選定的 visual.json')
        rec=entries[p.name];n=rec['triangles'];pos=[]
        for t in glb_positions(p,n,rec.get('texture')):
            if not all(map(math.isfinite,t)):raise ValueError('無效座標')
            a,b,c=[tuple(t[i:i+3]) for i in (0,3,6)];u=[b[i]-a[i] for i in range(3)];v=[c[i]-a[i] for i in range(3)];normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];l=math.hypot(*normal)
            if l<1e-7 or max(math.hypot(*u),math.hypot(*v),math.dist(b,c))>100:skipped+=1;continue
            if kind!='bridge-deck' and abs(normal[1])/l>.7:skipped+=1;continue
            if kind=='bridge-deck' and abs(normal[1])/l<=.7:skipped+=1;continue
            total+=1
            if total>20000:raise ValueError('超過 20,000 面；請縮小範圍')
            pos.extend([t[i] if i%3!=2 else -t[i] for i in range(9)]) # GLB south -> scene north
            if len(pos)==36000:result.append({'id':f'mesh-{len(result)}','kind':kind,'positions':pos});pos=[]
        if pos:result.append({'id':f'mesh-{len(result)}','kind':kind,'positions':pos})
    if not result:raise ValueError('沒有符合分類的三角面')
    obj={'schema':'pbfscape-collision/1','cityId':m['cityId'],'cityVersion':m['cityVersion'],'origin':m['origin'],'vertical':'city-local','verticalNote':note,'attribution':credit,'meshes':result}
    encoded=json.dumps(obj,ensure_ascii=False,separators=(',',':'))
    if len(encoded.encode())>8000000:raise ValueError('JSON 超過 8 MB')
    with output.open('x',encoding='utf-8') as f:f.write(encoded)
    print(f'輸出 {total} 面；略過 {skipped} 面。橋面僅檢核，不啟用碰撞。')

def main():
    import sys
    if sys.argv[1:]==['--interactive']:
        from convert_osm2world import readpath
        v=readpath('拖入獨立模型 visual.json：');fs=[]
        while True:
            raw=input('拖入一個 GLB；輸入 DONE 結束：').strip()
            if raw.upper()=='DONE':break
            import shlex
            parts=shlex.split(raw)
            if len(parts)!=1:raise ValueError('每次請拖入一個檔案')
            fs.append(Path(parts[0]).expanduser())
        k={'1':'building-wall','2':'bridge-pier','3':'bridge-deck'}[input('類別 1 牆面 / 2 橋墩 / 3 橋面檢核：').strip()]
        note=input('已核對的高度基準及偏移：');credit=input('來源完整署名：');out=readpath('拖入輸出父資料夾：')/'collision.json'
        if not fs or len(set(x.resolve() for x in fs))!=len(fs):raise ValueError('GLB 不可空白或重複')
        return convert(v,fs,k,note,credit,out)
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--visual',type=Path,required=True);p.add_argument('--glb',type=Path,nargs='+',required=True);p.add_argument('--kind',choices=['building-wall','bridge-pier','bridge-deck'],required=True);p.add_argument('--vertical-note',required=True);p.add_argument('--attribution',required=True);p.add_argument('--output',type=Path,required=True);a=p.parse_args()
    if len(set(x.resolve() for x in a.glb))!=len(a.glb):p.error('重複 GLB')
    convert(a.visual,a.glb,a.kind,a.vertical_note,a.attribution,a.output)
if __name__=='__main__':main()
