from pathlib import Path
import json, mimetypes, os, re
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
BASE='https://test.invalid/eduGame/games/PBFScape/'
fixture={'elements':[{'type':'node','id':1,'lat':23,'lon':120,'tags':{'highway':'traffic_signals'}}]}
for i,(dx,dz) in enumerate([(0,300),(300,0),(0,-300),(-300,0)],2):
    fixture['elements'] += [{'type':'node','id':i,'lat':23+dz/111195,'lon':120+dx/(111320*.9205)},{'type':'way','id':100+i,'nodes':[1,i],'tags':{'highway':'residential','width':'8','sidewalk':'both','name':f'Road {i}'}}]
fixture['simDrivePackage']={'name':'Synthetic integration intersection'}
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    for w,h in [(1366,768),(390,844),(768,1024),(1024,768)]:
        page=browser.new_page(viewport={'width':w,'height':h},accept_downloads=True,has_touch=w<800)
        errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
        def serve(route):
            url=route.request.url.split('?')[0]
            if url==BASE: url+='index.html'
            if url.startswith(BASE):
                path=root/url[len(BASE):]
                if path.is_file(): return route.fulfill(path=str(path),content_type=mimetypes.guess_type(path)[0] or 'application/octet-stream')
            if url.endswith('/eduGame/ga4.js'): return route.fulfill(body='',content_type='application/javascript')
            route.fulfill(status=404,body='not in offline fixture')
        page.route('**/*',serve)
        html=(root/'index.html').read_text()
        def script(m):
            path=root/m[1].split('?')[0]
            return '<script>'+path.read_text().replace('</script','<\\/script')+'</script>' if path.is_file() else ''
        def css(m):
            return '<style>'+ (root/m[1].split('?')[0]).read_text()+'</style>'
        html=re.sub(r'<script src="([^"]+)"></script>',script,html)
        html=re.sub(r'<link[^>]*href="([^"]+\.css[^"]*)"[^>]*>',css,html)
        html=html.replace('<head>','<head><base href="'+BASE+'"><script>window.fetch=async()=>new Response(JSON.stringify({schema:1,maps:[]}),{status:200});</script>',1)
        page.set_content(html,wait_until='load');assert page.evaluate('!!window.PBFJunctionPreview'),errors;page.evaluate('(data)=>driveLab.load(data)',fixture)
        page.wait_for_function('!driveLab.scene.empty');page.evaluate('driveLab.pause(true); car.x=0;car.z=0;driveLab.pause(false)')
        page.locator('#pj-launch').click();page.wait_for_function('paused===true')
        page.locator('#pj-radius').select_option('50');page.locator('#pj-build').click();page.wait_for_function('PBFJunctionPreview.snapshot?.entryPoints.length===4')
        assert page.evaluate('PBFJunctionPreview.snapshot.signals.length===1')
        before=page.evaluate('({x:car.x,z:car.z,t:traffic.time})');page.locator('#pj-3d').click();box=page.locator('#pj-canvas').bounding_box();page.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2);page.mouse.down();page.mouse.move(box['x']+box['width']/2+45,box['y']+box['height']/2+25,steps=5);page.mouse.up();page.mouse.wheel(0,-100)
        page.locator('#pj-2d').click();page.locator('#pj-reset').click();page.wait_for_timeout(100)
        coords=page.evaluate('''()=>{let el=document.getElementById('pj-canvas'),b=el.getBoundingClientRect(),q=PBFJunctionPreview.snapshot.entryPoints[0],z=Math.min(b.width,b.height)/(2*50+36);return {x:b.x+b.width/2+q.x*z,y:b.y+b.height/2-q.z*z}}''')
        page.mouse.click(coords['x'],coords['y']);assert page.locator('#pj-entry').is_visible()
        page.locator('#pj-car').evaluate('(el)=>{el.value=600;el.dispatchEvent(new Event("input"))}');assert page.evaluate('PBFJunctionPreview.snapshot.entryPoints.some(e=>e.vehicleDemand===600)')
        page.locator('#pj-entry-close').click();page.locator('#pj-settings').click();assert page.locator('#pj-drawer').is_visible();page.keyboard.press('Escape');assert page.locator('#pj-drawer').is_hidden()
        with page.expect_download() as d: page.locator('#pj-export').click()
        data=json.loads(Path(d.value.path()).read_text());assert data['entryPoints'][0]['vehicleDemand']==600
        assert before==page.evaluate('({x:car.x,z:car.z,t:traffic.time})')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.locator('#pj-back').click();assert page.locator('#pj').is_hidden();assert page.evaluate('!paused')
        page.wait_for_function('(t)=>traffic.time>t',arg=before['t']);assert not errors,errors
        print(f'PASS full host Chromium {w}x{h}: real scripts + synthetic OSM, pause/build, 4 entries, signal, 3D drag, demand, JSON, resume',flush=True)
        page.close()
    browser.close()
