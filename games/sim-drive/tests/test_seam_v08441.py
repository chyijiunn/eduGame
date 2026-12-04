"""Real MVT bytes via mocked HTTP, deliberately incomplete original seed."""
from pathlib import Path
import os,base64,math
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
exec((ROOT/'tests/test_sources_v0842.py').read_text().split('z=15;x=')[0])
raw=layer('roads',[(2,[(0,2048),(4096,2048)],{'kind':'minor_road','kind_detail':'residential','name':'Fixture road'})])
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox']);p=b.new_page();p.set_content((ROOT/'sim_drive_v0.84.4.1.html').read_text());p.evaluate('driveLab.pause(true)');p.evaluate('''b=>{window.clock=100000;Object.defineProperty(performance,'now',{value:()=>clock});window.calls=[];window.store=new Map;dbOp=async(mode,fn)=>fn({get:k=>({result:store.get(k)}),put:(v,k)=>{store.set(k,structuredClone(v));return {result:k}}}).result;let bytes=Uint8Array.from(atob(b),c=>c.charCodeAt(0));window.fetch=async(u,o)=>{let url=new URL(String(u));if(url.hostname!=='api.protomaps.com')throw Error('unexpected remote '+url.hostname);calls.push(url.pathname);return new Response(bytes,{status:200})};let n=2**15,x=17696,y=11101;window.origin={lat:Math.atan(Math.sinh(Math.PI*(1-2*(y+.5)/n)))*180/Math.PI,lon:(x+.5)/n*360-180};window.geo=(x,z)=>SDTiles.unproject({origin},x,z);window.packed=SDTiles.pack({elements:[{type:'way',id:44,tags:{highway:'residential'},geometry:[geo(-250,0),geo(100,0)]}]},{...origin,size:500,cols:1,rows:1,id:'praha-gap-fixture',name:'Praha gap fixture',version:'v1',source:'OSM fixture'}); }''',base64.b64encode(raw).decode());p.evaluate('''async()=>{await startStreaming(packed.manifest,null,packed.tiles);driveLab.pause(true);$('protoKey').value='test-key';$('protoConsent').checked=true;await SDProto.verify();car.x=220;car.z=0;car.vx=15;car.vz=0;car.yaw=Math.PI/2;stream.lastTick=-Infinity;streamTick(clock);await Promise.all([...stream.pending.values()]);clock+=250;stream.lastTick=-Infinity;streamTick(clock)}''')
 assert p.evaluate('stream.active.includes("1_0") && scene.bounds.maxX===750');assert p.evaluate('stream.tiles.get("1_0").seamVersion===2');assert p.evaluate('scene.roads.some(r=>r.id===44)');
 # The fixture has a real MVT road through the 150 m missing strip, not a fabricated line.
 for x in range(105,350,5):
  assert p.evaluate('(x)=>scene.roads.some(r=>segDist(x,0,r.a,r.b)<2.2)',x),x
 for x in range(-100,90,10):
  assert p.evaluate('(x)=>scene.roads.filter(r=>segDist(x,0,r.a,r.b)<.5).every(r=>r.id===44)',x),x
 assert p.evaluate('[...store.keys()].some(k=>k.endsWith(":protomaps-v4-seam2"))');print('PASS 150 m source gap repaired from MVT, original road preserved, no overlapping approximate centreline, versioned cache')
 # No matching road in source => no geometry is invented across a gap.
 assert p.evaluate('!scene.roads.some(r=>segDist(220,60,r.a,r.b)<3)');print('PASS no synthetic road in uncovered location');b.close()
