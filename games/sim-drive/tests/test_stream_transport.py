from pathlib import Path
import json, os
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
html=(root/'sim_drive_v0.84.2.1.html').read_text();m=json.loads((root/'maps/stream_demo/manifest.json').read_text());tiles={k:json.loads((root/f'maps/stream_demo/tiles/{k}.json').read_text()) for k in m['tiles']}
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox']);p=b.new_page();p.set_content(html);p.evaluate('driveLab.pause(true)')
 p.evaluate('''d=>{window.tileFixture=d;window.store=new Map;window.requests=[];window.fail=new Set;dbOp=async(mode,fn)=>{let r=fn({get:k=>({result:store.get(k)}),put:(v,k)=>{store.set(k,v);return {result:k}}});return r.result};fetchPackageJSON=async(url,signal)=>{let k=url.pathname.split('/').pop().replace('.json','');requests.push(k);if(fail.has(k))throw Error('HTTP 404');return tileFixture[k]}}''',tiles)
 p.evaluate('async m=>{await startStreaming(m,new URL("https://example.invalid/maps/demo/manifest.json"));driveLab.pause(true)}',m);assert p.evaluate('stream.active.length===9 && requests.length>=9');print('PASS simulated static tile requests')
 p.evaluate('''async()=>{stopStreaming();setScene(test);driveLab.pause(true);requests.length=0;await startStreaming('''+json.dumps(m)+''',new URL("https://example.invalid/maps/demo/manifest.json"));driveLab.pause(true)}''');assert p.evaluate('requests.length===0');print('PASS simulated cache hit')
 p.evaluate('''()=>{stream.tiles.delete('5_3');stream.failed.set('5_3','HTTP 404');car.x=520;car.z=100;car.vx=7;window.prev=scene;stream.lastTick=-Infinity;streamTick(performance.now())}''');assert p.evaluate('scene===prev && car.vx===7 && stream.failed.has("5_3")');print('PASS missing tile retains active window')
 b.close()
