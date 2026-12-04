from pathlib import Path
import json, os, re, zipfile
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
html=(root/'sim_drive_v0.84.4.1.html').read_text()
m=json.loads((root/'maps/stream_demo/manifest.json').read_text()); tiles={k:json.loads((root/f'maps/stream_demo/tiles/{k}.json').read_text()) for k in m['tiles']}
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox']);p=b.new_page(viewport={'width':1366,'height':768});errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html);p.evaluate('driveLab.pause(true)')
 p.evaluate('async d=>{await driveLab.startStreaming(d.manifest,null,d.tiles);driveLab.pause(true)}',{'manifest':m,'tiles':tiles});assert p.evaluate('driveLab.streaming.active.length===9 && scene.synthetic && !scene.roads.some(r=>!Number.isFinite(r.a.x+r.b.z))');print('PASS initial 9 tiles')
 # Shared OSM segments and buildings are unique after merging.
 assert p.evaluate('new Set(scene.roads.map(r=>r.id+":"+r.part)).size===scene.roads.length && new Set(scene.buildings.map(b=>b.id)).size===scene.buildings.length');print('PASS dedup cross-tile features')
 p.evaluate('''async()=>{for(let i=0;i<12;i++){stream.lastTick=-Infinity;streamTick(performance.now());await new Promise(r=>setTimeout(r,10))}}''')
 assert p.evaluate('stream.tiles.size===25');print('PASS 25 tile prefetch')
 # Inject a position near east seam; exercise state continuity on window replacement.
 p.evaluate('''()=>{window.beforeChange=stream.changed;car.x=520;car.z=0;car.vx=10;car.vz=0;car.rpm=3100;car.yaw=Math.PI/2;wheel[0].omega=42;simTime=17;stream.lastTick=-Infinity;streamTick(performance.now())}''');assert p.evaluate('driveLab.streaming.changed===beforeChange+1 && driveLab.streaming.center[0]===4 && car.x===520&&car.vx===10&&car.rpm===3100&&wheel[0].omega===42&&simTime===17');print('PASS seam swap preserves physics state (injected position)')
 p.evaluate('''async()=>{for(let i=0;i<12;i++){stream.lastTick=-Infinity;streamTick(performance.now());await new Promise(r=>setTimeout(r,10))}}''');assert p.evaluate('stream.tiles.size<=25 && !stream.tiles.has("1_3")');print('PASS memory unload')
 # Actual physics movement across adjacent tile boundary (no position injection after start).
 p.evaluate('''()=>{traffic.enabled=false;traffic.agents=[];car.x=490;car.z=0;car.yaw=Math.PI/2;car.vx=12;car.vz=0;car.wy=0;car.steer=0;wheel.forEach(w=>w.omega=12/radius);keys.clear();keys.add('KeyW')}''')
 p.evaluate('''async()=>{for(let i=0;i<12;i++){driveLab.step(15);stream.lastTick=-Infinity;streamTick(performance.now());await new Promise(r=>setTimeout(r,10))}}''');assert p.evaluate('car.x>500 && car.vx>0 && currentRoad(car.x,car.z)!=null');print('PASS actual fixed-step drive across seam')
 # boundary clamp
 p.evaluate('car.x=scene.bounds.maxX-1;car.vx=30;collide(car)');assert p.evaluate('car.vx===0 && car.x<scene.bounds.maxX');print('PASS unloaded boundary stops car')
 p.evaluate('setScene(test);driveLab.pause(true);streamTick(performance.now())');assert p.evaluate('$("streamHud").hidden');print('PASS legacy scene switch')
 assert not errors,errors
 # Editor with real file input & real zip download, synthetic inputs clearly marked only for test.
 e=b.new_page(accept_downloads=True);editor=(root/'map_editor.html').read_text();editor=re.sub(r'<script src="([^"\n]+)"></script>',lambda m:'<script>\n'+(root/m[1]).read_text()+'\n</script>',editor);e.set_content(editor);e.click('[data-mode=geofabrik]');e.click('#geoAdvanced');e.evaluate('d=>accept(d)',{'elements':tiles['3_3']['elements']});e.fill('#coords','23, 120');e.check('#confirm');e.click('#pack');assert e.is_enabled('#zip');
 with e.expect_download() as dl:e.click('#zip')
 z=dl.value.path();zf=zipfile.ZipFile(z);assert zf.testzip() is None;assert 'tainan_custom/manifest.json' in zf.namelist();print('PASS editor ZIP CRC and manifest')
 b.close()
