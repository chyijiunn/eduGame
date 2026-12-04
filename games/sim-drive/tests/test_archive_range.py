"""Actual archive bytes via mock Range responses; synthetic data and storage mock."""
import json, tempfile, zipfile, threading, http.server, functools, subprocess, pathlib, os, shutil, re
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Handler(http.server.SimpleHTTPRequestHandler):
    calls=[]
    def log_message(self,*a): pass
    def do_GET(self):
        if self.path.endswith('expansion.pmtiles'):
            path=pathlib.Path(self.translate_path(self.path));r=self.headers.get('Range');assert r
            a,b=map(int,re.fullmatch(r'bytes=(\d+)-(\d+)',r).groups());length=path.stat().st_size
            if b>=length:self.send_error(416);return
            self.calls.append((a,b,length));self.send_response(206);self.send_header('Content-Range',f'bytes {a}-{b}/{length}');self.send_header('Content-Length',str(b-a+1));self.send_header('ETag','"fixture-v1"');self.end_headers()
            with path.open('rb') as f:f.seek(a);self.wfile.write(f.read(b-a+1))
        else:super().do_GET()
with tempfile.TemporaryDirectory() as tmp:
    t=pathlib.Path(tmp);site=t/'site';site.mkdir();shutil.copy(ROOT/'sim_drive_v0.84.4.1.html',site/'index.html')
    # use the exact production partitioner to build a larger source city
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox']);ctx=browser.new_context();p=ctx.new_page();p.route('**/*',lambda r:r.abort() if not r.request.url.startswith('http://127.0.0.1:') else r.continue_());p.set_content((ROOT/'sim_drive_v0.84.4.1.html').read_text());p.evaluate('driveLab.pause(true)')
        packed=p.evaluate('''()=>{let o={lat:50.088,lon:14.42},geo=(x,z)=>SDTiles.unproject({origin:o},x,z),raw={elements:[{type:'way',id:33,tags:{highway:'residential',name:'fixture street'},geometry:[geo(-1240,0),geo(1240,0)]}]};let p=SDTiles.pack(raw,{...o,size:500,cols:5,rows:3,id:'fixture',name:'Fixture',version:'test-v1',source:'OSM synthetic fixture'}),b={minX:-1250,maxX:1250,minZ:-750,maxZ:750},l=SDElevation.layout(o,b,25);p.manifest.elevation={...l,schema:1,reference:100,source:'fixture',attribution:'synthetic',heights:Array.from({length:l.nx*l.nz},(_,i)=>100+(b.minX+i%l.nx*l.dx)*.01)};return p}''')
        z=t/'full.zip'
        with zipfile.ZipFile(z,'w') as f:
            f.writestr('fixture/manifest.json',json.dumps(packed['manifest']));f.writestr('fixture/LICENSE.txt','Synthetic test only')
            for k,v in packed['tiles'].items():f.writestr('fixture/tiles/'+k+'.json',json.dumps(v))
        subprocess.run(['python',str(ROOT/'tools/make_stream_archive.py'),str(z),'--output',str(t/'out'),'--cols','1','--rows','1','--id','fixture'],check=True)
        cities=site/'cities';cities.mkdir()
        with zipfile.ZipFile(t/'out/fixture_tiles.zip') as f:f.extractall(cities)
        (cities/'catalog.json').write_text(json.dumps({'schema':1,'maps':[json.loads((cities/'catalog-entry.json').read_text())]}));(site/'maps').mkdir();(site/'maps/system-catalog.json').write_text('{"schema":1,"maps":[]}')
        import base64
        archive=(cities/'fixture/expansion.pmtiles').read_bytes();cfg=json.loads((cities/'fixture/expansion.json').read_text());seed=json.loads((cities/'fixture/manifest.json').read_text());tiles={k:json.loads((cities/'fixture/tiles'/f'{k}.json').read_text()) for k in seed['tiles']}
        p.evaluate("""({cfg,seed,tiles,base64})=>{window.store=new Map;window.calls=[];window.seed=seed;window.seedtiles=tiles;let bytes=Uint8Array.from(atob(base64),x=>x.charCodeAt(0));dbOp=async(mode,fn)=>fn({get:k=>({result:store.get(k)}),put:(v,k)=>{store.set(k,structuredClone(v));return {result:k}}}).result;window.fetch=async(u,o)=>{u=String(u);if(u.endsWith('expansion.json'))return new Response(JSON.stringify(cfg),{status:200});let [a,b]=o.headers.Range.slice(6).split('-').map(Number);calls.push([a,b,bytes.length]);return new Response(bytes.slice(a,b+1),{status:206,headers:{'Content-Range':`bytes ${a}-${b}/${bytes.length}`,'ETag':'fixture-v1'}})} }""",{'cfg':cfg,'seed':seed,'tiles':tiles,'base64':base64.b64encode(archive).decode()})
        p.evaluate("""async()=>{await startStreaming(seed,new URL('https://fixture.invalid/cities/fixture/manifest.json'),seedtiles);driveLab.pause(true)}""");p.wait_for_function('stream && !!SDExpand.sourceFor(stream.manifest)');p.evaluate("""async()=>{car.x=220;car.z=0;car.vx=15;car.vz=0;car.rpm=3100;stream.lastTick=-Infinity;streamTick(performance.now());await Promise.all([...stream.pending.values()]);stream.lastTick=-Infinity;streamTick(performance.now())}""");assert p.evaluate('stream.active.includes("1_0") && scene.bounds.maxX===750 && car.x===220 && car.rpm===3100 && $("streamHud").hidden'),p.evaluate('({active:stream.active,failed:[...stream.failed],info:$("streamInfo").textContent})');assert p.evaluate('calls.length>0 && calls.every(([a,b,n])=>b-a+1<n)');assert p.evaluate('Math.abs(groundHeight(scene,251,0)-2.51)<1e-7');print('PASS archive bytes, simulated Range, automatic sidecar, seam, hidden HUD')
        p.evaluate("""()=>{traffic.enabled=false;traffic.agents=[];car.x=244;car.y=groundHeight(scene,car.x,0)+cfg.cg;car.z=0;car.yaw=Math.PI/2;car.vx=14;car.vz=0;car.wy=0;wheel.forEach(w=>w.omega=14/radius);keys.clear();keys.add('KeyW');driveLab.step(120)}""");assert p.evaluate('car.x>250 && currentRoad(car.x,car.z)!=null');print('PASS actual compatible-mode physics crosses seed border')
        p.evaluate("""async()=>{let count=calls.length;await startStreaming(seed,new URL('https://fixture.invalid/cities/fixture/manifest.json'),seedtiles);driveLab.pause(true);car.x=220;car.vx=15;stream.lastTick=-Infinity;streamTick(performance.now());await Promise.all([...stream.pending.values()]);stream.lastTick=-Infinity;streamTick(performance.now());if(calls.length!==count)throw Error('cache miss')}""");assert p.evaluate('stream.active.includes("1_0")');print('PASS revision-scoped cache reuse (storage mock)');browser.close()
