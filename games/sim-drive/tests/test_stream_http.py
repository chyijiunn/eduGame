from pathlib import Path
import os, json, mimetypes
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox']);p=b.new_page();requests=[];fail=set();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 def serve(route):
  path=route.request.url.split('https://sim-drive.test/',1)[-1];path=path.split('?')[0] or 'index.html';f=root/path
  if '/tiles/' in path:requests.append(path)
  if path in fail or not f.is_file():route.fulfill(status=404,body='missing');return
  route.fulfill(status=200,body=f.read_bytes(),content_type=mimetypes.guess_type(str(f))[0] or 'application/octet-stream')
 p.route('https://sim-drive.test/**',serve);p.goto('https://sim-drive.test/index.html');p.wait_for_function('mapCatalog.length===2');p.evaluate('driveLab.pause(true)');p.evaluate('$("packagedMap").value="stream_demo"');p.evaluate('loadPackaged()');p.wait_for_function('!!driveLab.streaming');p.evaluate('driveLab.pause(true)');assert len(requests)>=9;print('PASS modular HTTP manifest and tile loading (intercepted origin)')
 p.wait_for_function('stream.pending.size===0');p.wait_for_timeout(300);p.wait_for_function('stream.pending.size===0');p.evaluate('stopStreaming();setScene(test);driveLab.pause(true)');p.wait_for_timeout(500);requests.clear();p.reload();p.wait_for_function('mapCatalog.length===2');p.evaluate('driveLab.pause(true)');p.evaluate('$("packagedMap").value="stream_demo"');p.evaluate('loadPackaged()');p.wait_for_function('!!driveLab.streaming');p.evaluate('driveLab.pause(true)');assert len([r for r in requests if r.endswith(tuple('/'+k+'.json' for k in ['2_2','3_2','4_2','2_3','3_3','4_3','2_4','3_4','4_4']))])==0,requests;print('PASS real Chromium IndexedDB across reload (same origin)')
 # Failure on new window: retain prior active bounds and do not reset vehicle.
 p.evaluate('''()=>{stream.tiles.delete('5_3');stream.failed.set('5_3','HTTP 404');car.x=520;car.z=100;car.vx=7;window.prev=scene;stream.lastTick=-Infinity;streamTick(performance.now())}''');assert p.evaluate('scene===prev && car.vx===7 && stream.failed.has("5_3")');print('PASS failed tile retains active window')
 assert not errors,errors;b.close()
