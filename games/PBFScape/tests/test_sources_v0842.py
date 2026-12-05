"""Independent synthetic PMTiles v3 MVT archive; local/Range read -> editor -> game.
Geofabrik polygon index fixture, not live provider. No internet dependency.
"""
import gzip, json, math, os, re, struct, tempfile, zipfile, base64
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
def inline(name):
 h=(ROOT/name).read_text();h=re.sub(r'<link rel="stylesheet" href="([^"\n]+)">',lambda m:'<style>'+ (ROOT/m[1]).read_text()+'</style>',h);h=re.sub(r'<script src="([^"\n]+)"></script>',lambda m:'<script>\n'+(ROOT/m[1]).read_text()+'\n</script>',h);return h.replace('data-distribution="modular"','data-distribution="standalone"')
def var(n):
 if n<0:n+=1<<64
 b=bytearray()
 while n>127:b.append((n&127)|128);n>>=7
 b.append(n);return bytes(b)
def field(k,n):return var(k<<3)+var(n)
def buf(k,b):return var((k<<3)|2)+var(len(b))+b
def string(k,s):return buf(k,s.encode())
def zz(n):return n*2 if n>=0 else -n*2-1
def geom(points,poly=False):
 p=points[0];a=[9,zz(p[0]),zz(p[1]),((len(points)-1)<<3)|2]
 for q in points[1:]:a.extend([zz(q[0]-p[0]),zz(q[1]-p[1])]);p=q
 if poly:a.append(15)
 return b''.join(map(var,a))
def layer(name,features):
 keys=[];values=[];fs=[]
 for i,(typ,points,props) in enumerate(features,1):
  tags=[]
  for k,v in props.items():
   if k not in keys:keys.append(k)
   val=field(7,int(v)) if isinstance(v,bool) else field(4,v) if isinstance(v,int) else string(1,v)
   if val not in values:values.append(val)
   tags.extend([keys.index(k),values.index(val)])
  fs.append(buf(2,field(1,i)+buf(2,b''.join(map(var,tags)))+field(3,typ)+buf(4,geom(points,typ==3))))
 return buf(3,string(1,name)+b''.join(fs)+b''.join(string(3,k) for k in keys)+b''.join(buf(4,v) for v in values)+field(5,4096)+field(15,2))
def hid(z,x,y):
 # Reference recursive quadrant rotation, independent of JS loop.
 if z==0:return 0
 n=1<<(z-1);rx=x>=n;ry=y>=n;xx=x%n;yy=y%n
 if not ry:
  if rx:xx=n-1-xx;yy=n-1-yy
  xx,yy=yy,xx
 return n*n*((3*rx)^ry)+hid(z-1,xx,yy)
z=15;x=27306;y=14232;n=2**z;lon=(x+.5)/n*360-180;lat=math.degrees(math.atan(math.sinh(math.pi*(1-2*(y+.5)/n))))
raw=layer('roads',[(2,[(-50,2048),(4200,2048)],{'kind':'minor_road','kind_detail':'residential','name':'Fixture road'}),(2,[(2000,1700),(2000,2400)],{'kind_detail':'trunk_link','is_bridge':True,'layer':1}),(2,[(1700,1900),(2400,1900)],{'kind_detail':'residential','is_tunnel':True,'layer':-1})])+layer('buildings',[(3,[(2100,2100),(2190,2100),(2190,2190),(2100,2190)],{'kind':'building','height':12})])+layer('water',[(3,[(1800,2200),(1950,2200),(1950,2400),(1800,2400)],{'kind':'river'})])
tile=gzip.compress(raw);meta=gzip.compress(json.dumps({'attribution':'Synthetic test only','vector_layers':[{'id':'roads'}]}).encode());leaf=gzip.compress(b''.join(map(var,[1,(4**z-1)//3+hid(z,x,y),1,len(tile),1])));root=gzip.compress(b''.join(map(var,[1,0,0,len(leaf),1])));h=bytearray(127);h[:8]=b'PMTiles\x03';off=127;struct.pack_into('<QQQQQQQQQQQ',h,8,off,len(root),off+len(root),len(meta),off+len(root)+len(meta),len(leaf),off+len(root)+len(meta)+len(leaf),len(tile),1,1,1);h[96:102]=bytes([1,2,2,1,z,z]);struct.pack_into('<iiii',h,102,-1800000000,-850000000,1800000000,850000000);archive=bytes(h)+root+meta+leaf+tile
with tempfile.TemporaryDirectory() as d,sync_playwright() as pw:
 d=Path(d);f=d/'fixture.pmtiles';f.write_bytes(archive);b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox']);p=b.new_page(accept_downloads=True,viewport={'width':390,'height':844});errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(inline('map_editor.html'))
 # source index with nested coverage and a hole; select small region first, omit one with hole
 def ring(r):a,c,b,d=r;return [[a,c],[b,c],[b,d],[a,d],[a,c]]
 def feat(name,outer,hole=None):return {'type':'Feature','properties':{'id':name,'name':name,'urls':{'pbf':f'https://download.geofabrik.de/{name}-latest.osm.pbf','html':f'https://download.geofabrik.de/{name}.html'}},'geometry':{'type':'MultiPolygon','coordinates':[[ring(outer)]+([ring(hole)] if hole else [])]}}
 idx={'type':'FeatureCollection','features':[feat('wide',[119,lat-1,121,lat+1]),feat('small',[lon-.1,lat-.1,lon+.1,lat+.1]),feat('hole',[lon-.05,lat-.05,lon+.05,lat+.05],[lon-.01,lat-.01,lon+.01,lat+.01])]}
 assert p.is_visible('#geoPanel') and not p.is_visible('#coords') and not p.is_visible('#widthKm') and not p.is_visible('#preview')
 assert p.locator('#geoDirectory').get_attribute('href')=='https://download.geofabrik.de/' and p.locator('#indexDownload').get_attribute('href')=='https://download.geofabrik.de/index-v1.json'
 assert p.locator('#findRegion').count()==0 and p.locator('#pbfCommand').count()==0 and p.locator('#copyCommand').count()==0
 p.evaluate('()=>{window.indexFetches=0;window.fetch=async()=>{indexFetches++;throw Error("offline")}}');p.locator('#indexFile').set_input_files({'name':'index.json','mimeType':'application/json','buffer':json.dumps(idx).encode()});p.wait_for_function('regionAll.length===3');p.locator('#regionFilter').fill('small');assert p.locator('#regionSelect option').all_text_contents()==['small · small'];assert p.locator('#regionLinks a').first.get_attribute('href').endswith('small-latest.osm.pbf');assert p.evaluate('indexFetches===0');print('PASS offline Geofabrik import and name filter, no fetch',flush=True)
 p.locator('#regionFilter').fill('no match');assert p.locator('#regionSelect option').count()==0 and p.locator('#regionLinks a').count()==0
 p.locator('#indexFile').set_input_files({'name':'bad.json','mimeType':'application/json','buffer':b'{}'});p.wait_for_function('document.querySelector("#indexStatus").textContent.includes("匯入未完成")')
 for width in (320,390,768,1024,1366):
  p.set_viewport_size({'width':width,'height':900})
  for m in ('geofabrik','pmtiles','overpass'):
   p.click('[data-mode='+m+']');assert p.evaluate('document.documentElement.scrollWidth<=innerWidth');assert p.locator('[role=tab][aria-selected=true]').count()==1;assert p.is_visible('#widthKm')==(m!='geofabrik');assert p.is_visible('#pmPanel')==(m=='pmtiles');assert p.is_visible('#geoPanel')==(m=='geofabrik');assert p.is_visible('#download')==(m=='overpass');assert p.is_visible('#source')==(m=='overpass')
 p.click('[data-mode=geofabrik]');p.click('#geoAdvanced');assert p.is_visible('#widthKm') and p.is_visible('#getElevation') and not p.is_visible('#download');p.click('#geoAdvanced');assert not p.is_visible('#widthKm');p.click('[data-mode=pmtiles]');p.locator('#coords').fill(f'{lat}, {lon}');p.locator('#size').select_option('250');p.locator('#widthKm').fill('.25');p.locator('#heightKm').fill('.25');print('PASS source tabs, optional geo post-processing, five screen widths',flush=True)
 p.locator('#widthKm').fill('5');p.locator('#heightKm').fill('5');assert p.evaluate('opts().cols===20');p.locator('#size').select_option('500');assert p.evaluate('opts().cols===10 && opts().rows===10');p.click('[data-mode=overpass]');assert p.evaluate('opts().cols*opts().size<=1000 && opts().rows*opts().size<=1000');print('PASS source-dependent limits and independent dimension/tile controls',flush=True)
 p.click('[data-mode=pmtiles]');p.locator('#size').select_option('250');p.locator('#widthKm').fill('.25');p.locator('#heightKm').fill('.25');p.locator('#pmFile').set_input_files(str(f));p.click('#loadPm');p.wait_for_function('data?.provenance?.method==="pmtiles"');assert p.evaluate('SDOSM.report(data).bridges===1 && SDOSM.report(data).tunnels===1 && SDOSM.report(data).buildings===1 && SDOSM.report(data).water===1 && data.elements.some(e=>e.tags.layer==="-1")');p.check('#confirm');p.click('#pack');assert p.is_enabled('#zip');assert p.evaluate('packed.manifest.provenance.method==="pmtiles" && packed.manifest.tiles.length===1');
 with p.expect_download() as dl:p.click('#zip')
 out=d/'city.zip';dl.value.save_as(out);assert zipfile.ZipFile(out).testzip() is None;print('PASS local gzip PMTiles root/leaf + MVT + source manifest + city ZIP',flush=True)
 # Real browser Response stream for mocked Range; no whole archive fallback.
 p.evaluate('''b=>{let a=Uint8Array.from(atob(b),c=>c.charCodeAt(0));window.rangeCalls=[];window.fetch=async(u,o)=>{let m=/bytes=(\\d+)-(\\d+)/.exec(o.headers.Range),s=+m[1],e=+m[2];rangeCalls.push([s,e]);return new Response(a.slice(s,e+1),{status:206,headers:{'Content-Range':`bytes ${s}-${e}/${a.length}`,'ETag':'fixture'}})}}''',base64.b64encode(archive).decode());p.locator('#pmFile').set_input_files([]);p.locator('#pmUrl').fill('https://example.test/fixture.pmtiles');p.check('#pmPermission');p.click('#loadPm');p.wait_for_function('data?.provenance?.archive==="https://example.test/fixture.pmtiles"');assert p.evaluate('rangeCalls.length>=5 && rangeCalls.every(r=>r[1]-r[0]+1<100000)');p.evaluate('window.fetch=async()=>new Response(new Uint8Array(128),{status:200})');p.click('#loadPm');p.wait_for_function('document.querySelector("#sourceStatus").textContent.includes("HTTP 206")');print('PASS HTTP Range 206 and reject whole-file HTTP 200',flush=True)
 # Game can consume actual downloaded package unchanged.
 g=b.new_page();g.on('pageerror',lambda e:errors.append(str(e)));g.set_content(inline('index.html'));g.evaluate('driveLab.pause(true)');g.evaluate('''async b=>{let p=await SDLocalCities.unzip(Uint8Array.from(atob(b),c=>c.charCodeAt(0)).buffer);await driveLab.startStreaming(p.manifest,null,p.tiles);driveLab.pause(true)}''',base64.b64encode(out.read_bytes()).decode());assert g.evaluate('scene.roads.length>0 && stream.manifest.provenance.method==="pmtiles"');assert not errors,errors;print('PASS editor ZIP -> existing game stream loader',flush=True);b.close()
