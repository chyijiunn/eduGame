"""Synthetic 10 x 10 km XML -> desktop converter -> real browser ZIP loader.
Optional actual PBF round-trip if osmium exists; no real geographic data or network.
"""
import base64, json, math, os, shutil, subprocess, sys, tempfile, zipfile
from pathlib import Path
from xml.etree.ElementTree import Element, SubElement, ElementTree
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as d:
 d=Path(d); src=d/'fixture.osm'; o=Element('osm',version='0.6'); nodes={}
 def n(x,z):
  if (x,z) not in nodes:
   i=len(nodes)+1;nodes[x,z]=i;SubElement(o,'node',id=str(i),version='1',lat=str(23+z/111195),lon=str(120+x/(111320*math.cos(math.radians(23)))))
  return nodes[x,z]
 ways=[]
 def w(i,points,tags):ways.append((i,[n(*p) for p in points],tags))
 # Shared intersections; 21 x 21 road grid over 100 km².
 for i in range(21):
  z=-5000+500*i;w(100+i,[(x,z) for x in range(-5000,5001,500)],{'highway':'residential','lanes':'2','name':'Synthetic road'})
 for i in range(21):
  x=-5000+500*i;w(200+i,[(x,z) for z in range(-5000,5001,500)],{'highway':'residential','lanes':'2'})
 w(500,[(40,40),(80,40),(80,80),(40,80),(40,40)],{'building':'yes','height':'12','roof:shape':'gabled'})
 w(501,[(100,100),(180,100),(180,180),(100,180),(100,100)],{})
 w(502,[(120,120),(140,120),(140,140),(120,140),(120,120)],{})
 w(503,[(250,300),(350,300)],{'highway':'trunk_link','bridge':'yes','layer':'1'})
 for i,refs,tags in ways:
  e=SubElement(o,'way',id=str(i),version='1')
  for ref in refs:SubElement(e,'nd',ref=str(ref))
  for k,v in tags.items():SubElement(e,'tag',k=k,v=v)
 r=SubElement(o,'relation',id='700',version='1');SubElement(r,'member',type='way',ref='501',role='outer');SubElement(r,'member',type='way',ref='502',role='inner');SubElement(r,'tag',k='type',v='multipolygon');SubElement(r,'tag',k='natural',v='water')
 r=SubElement(o,'relation',id='701',version='1');SubElement(r,'member',type='way',ref='110',role='from');SubElement(r,'member',type='node',ref=str(nodes[0,0]),role='via');SubElement(r,'member',type='way',ref='210',role='to');SubElement(r,'tag',k='type',v='restriction');SubElement(r,'tag',k='restriction',v='no_left_turn')
 ElementTree(o).write(src,encoding='utf-8',xml_declaration=True)
 dest=d/'out'; args=['--id','fixture','--name','合成測試城','--lat','23','--lon','120','--size','500','--cols','20','--rows','20']; cmd=[sys.executable,str(root/'tools/pbf_convert.py'),str(src),'--xml',*args,'--output',str(dest)]
 subprocess.run(cmd,check=True);report=json.loads((dest/'conversion-report.json').read_text());assert report['tiles']==400 and report['nonempty']==400 and report['directZip'] and report['features']['bridges']==1 and report['features']['restrictions']==1
 z=dest/'fixture_tiles.zip';assert zipfile.ZipFile(z).testzip() is None
 assert subprocess.run(cmd,capture_output=True).returncode!=0
 print('PASS 400 tiles, archive CRC, no overwrite, bridge and restriction metadata',flush=True)
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox']);p=b.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content((root/'sim_drive_v0.84.4.1.html').read_text());p.evaluate('driveLab.pause(true)')
  # Pass ZIP bytes through actual game importer, not manually parsed fixture JSON.
  p.evaluate('''async bytes=>{let a=await SDLocalCities.unzip(Uint8Array.from(atob(bytes),c=>c.charCodeAt(0)).buffer);window.pack=a;await driveLab.startStreaming(a.manifest,null,a.tiles);driveLab.pause(true)}''',base64.b64encode(z.read_bytes()).decode())
  assert p.evaluate('driveLab.streaming.active.length===9 && scene.roads.length>0 && pack.manifest.tiles.length===400')
  assert p.evaluate('pack.manifest.features.bridges===1 && Object.values(pack.tiles).flatMap(t=>t.elements).some(e=>e.type==="relation" && e.id===700 && e.members[1].geometry.length===5) && Object.values(pack.tiles).flatMap(t=>t.elements).some(e=>e.sourceNodes?.every(Number.isInteger))')
  p.evaluate('''async()=>{for(let i=0;i<12;i++){stream.lastTick=-Infinity;streamTick(performance.now());await new Promise(r=>setTimeout(r,10))}}''');assert p.evaluate('stream.tiles.size<=25')
  p.evaluate('''()=>{traffic.enabled=false;traffic.agents=[];car.x=490;car.z=0;car.yaw=Math.PI/2;car.vx=12;car.vz=0;car.wy=0;car.steer=0;wheel.forEach(w=>w.omega=12/radius);keys.clear();keys.add('KeyW')}''')
  p.evaluate('''async()=>{for(let i=0;i<12;i++){driveLab.step(15);stream.lastTick=-Infinity;streamTick(performance.now());await new Promise(r=>setTimeout(r,10))}}''');assert p.evaluate('car.x>500 && car.vx>0 && currentRoad(car.x,car.z)!=null')
  assert not errors,errors;b.close();print('PASS game ZIP loader, 9 active, <=25 prefetched, actual fixed-step crossing',flush=True)
 if shutil.which('osmium'):
  pbf=d/'fixture.osm.pbf';subprocess.run(['osmium','cat',str(src),'-o',str(pbf)],check=True)
  subprocess.run([sys.executable,str(root/'tools/pbf_convert.py'),str(pbf),*args,'--output',str(d/'pbf-out')],check=True)
  print('PASS actual synthetic PBF round trip')
 else:print('SKIP actual PBF round trip: Osmium binary not installed')
