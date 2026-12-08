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
    for w,h in ([(int(v.split("x")[0]),int(v.split("x")[1])) for v in os.environ["PBF_TEST_SIZES"].split(",")] if os.environ.get("PBF_TEST_SIZES") else [(1366,768),(390,844),(768,1024),(1024,768)]):
        page=browser.new_page(viewport={'width':w,'height':h},accept_downloads=True,has_touch=w<800)
        errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
        def serve(route):
            url=route.request.url.split('?')[0]
            if url==BASE: url+='index.html'
            if os.environ.get('PBF_TEST_MODEL_API') and url.endswith('/libs/jscad/jscad-modeling.min.js'):
                return route.fulfill(body=(root/'tests/model-api-fixture.cjs').read_text()+';window.jscadModeling=window.TEST_MODEL_API;',content_type='application/javascript')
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
        html=html.replace('<head>','<head><base href="'+BASE+'"><script>Object.defineProperty(window,"localStorage",{value:{_m:new Map(),getItem(k){return this._m.get(k)??null},setItem(k,v){this._m.set(k,String(v))},removeItem(k){this._m.delete(k)}}});window.fetch=async()=>new Response(JSON.stringify({schema:1,maps:[]}),{status:200});</script>',1)
        page.set_content(html,wait_until='load');assert page.evaluate('!!window.PBFJunctionPreview'),errors;page.evaluate('(data)=>driveLab.load(data)',fixture)
        page.wait_for_function('!driveLab.scene.empty');page.evaluate('driveLab.pause(true); car.x=0;car.z=0;driveLab.pause(false)')
        assert page.locator('#viewTools #pj-launch').count()==0
        assert page.locator('#raceCycles').evaluate('(el)=>el.parentElement.lastElementChild.id==="pj-launch-group"')
        page.locator('#settings').click();page.locator('#raceCycles').locator('..').locator('summary').click();page.locator('#pj-launch').click();page.wait_for_function('paused===true')
        assert not page.locator('#drawer').evaluate('(el)=>el.classList.contains("open")')
        assert page.locator('#view').evaluate('(el)=>!!el.closest("[inert]")');assert page.locator('#pj-settings').is_visible();assert page.locator('#pj-info-btn').is_visible()
        assert page.locator('#pj header,#pj footer,#pj-status').count()==0
        assert page.locator('#pj-canvas').bounding_box()=={'x':0,'y':0,'width':w,'height':h}
        page.wait_for_function('document.getElementById("pj-drawer").classList.contains("open")')
        page.locator('#pj-msg').wait_for(state='visible');page.locator('#pj-scale').wait_for(state='visible');tile=page.locator('#pj-build').bounding_box();assert abs(tile['width']-tile['height'])<2 and tile['width']>=44
        if os.environ.get('PBF_UI_SCREENSHOTS'): page.screenshot(path=f'/tmp/pbf-drawer-{w}x{h}.png',animations='disabled')
        page.locator('#pj-info-btn').click();assert page.locator('#pj-info').is_visible();page.locator('#pj-info-btn').click();assert page.locator('#pj-info').is_hidden()
        page.locator('#pj-layer-section summary').click();page.locator('#pj-buildings-tile').click();assert page.locator('#pj-buildings-tile').get_attribute('aria-pressed')=='false';page.locator('#pj-buildings-tile').click();page.locator('#pj-layer-section summary').click()
        [page.locator('#pj-radius-tile').click() for _ in range(3)];assert page.locator('#pj-radius').input_value()=='50';page.locator('#pj-build').click();page.wait_for_function('PBFJunctionPreview.snapshot?.entryPoints.length===4')
        assert page.evaluate('PBFJunctionPreview.snapshot.signals.length===1 && PBFJunctionPreview.snapshot.lanes.length===8 && PBFJunctionPreview.snapshot.signalGroups.length===4');assert page.locator('#pj-entry-select').is_visible();assert page.locator('#pj-car').is_visible();assert page.locator('#pj-candidate').evaluate('(el)=>getComputedStyle(el).fontSize')=='12px';page.locator('#pj-car-out').fill('125');page.locator('#pj-car-out').press('Tab');assert page.evaluate('PBFJunctionPreview.snapshot.entryPoints[0].vehicleDemand===125');page.locator('#pj-car-add').click();assert page.evaluate('PBFJunctionPreview.snapshot.entryPoints[0].vehicleDemand===225');assert page.evaluate('PBFJunctionPreview.snapshot.pedestrianEntries.length>0');page.locator('#pj-entry-select').select_option('P1');page.locator('#pj-ped-out').fill('87');page.locator('#pj-ped-out').press('Tab');assert page.evaluate('PBFJunctionPreview.snapshot.pedestrianEntries[0].pedestrianDemand===87');page.locator('#pj-entry-select').select_option('in-1')
        if os.environ.get('PBF_TEST_MODEL_API'):
            page.locator('#pj-model-section summary').click();page.locator('#pj-model-open').click();page.wait_for_function('PBFJunctionPreview.model?.id==="car"');assert page.evaluate('PBFJunctionPreview.mode==="3D"');page.locator('#pj-model-select').select_option('wheelchair');page.wait_for_function('PBFJunctionPreview.model?.id==="wheelchair"');old=page.evaluate('PBFJunctionPreview.model.dimensions.width');page.locator('#pj-model-width').fill('1.25');page.locator('#pj-model-width').press('Tab');assert abs(page.evaluate('PBFJunctionPreview.model.dimensions.width')/old-1.25)<1e-8;page.locator('#pj-model-collider').click();assert page.locator('#pj-model-collider').get_attribute('aria-pressed')=='true'
            with page.expect_download() as m: page.locator('#pj-model-export').click()
            models=json.loads(Path(m.value.path()).read_text());assert len(models['models'])==12 and all(x['meshFaces'] for x in models['models']);page.locator('#pj-model-back').click();assert page.evaluate('PBFJunctionPreview.model===null && PBFJunctionPreview.snapshot.entryPoints.length===4');page.locator('#pj-model-section summary').click();print(f'PASS model UI {w}x{h} with synthetic modeling API: preview, dimensions, collision toggle, mesh export, scene retained',flush=True)
        before=page.evaluate('({x:car.x,z:car.z,t:traffic.time})');page.locator('#pj-3d').click();page.locator('#pj-shade').click(position={'x':5,'y':5});page.wait_for_timeout(220);box=page.locator('#pj-canvas').bounding_box();page.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2);page.mouse.down();page.mouse.move(box['x']+box['width']/2+45,box['y']+box['height']/2+25,steps=5);page.mouse.up();page.mouse.wheel(0,-100)
        page.locator('#pj-settings').click();page.locator('#pj-2d').click();page.locator('#pj-reset').click();page.keyboard.press('Escape');page.wait_for_timeout(240)
        coords=page.evaluate('''()=>{let el=document.getElementById('pj-canvas'),b=el.getBoundingClientRect(),q=PBFJunctionPreview.snapshot.entryPoints[0],z=Math.min(b.width,b.height)/(2*50+36);return {x:b.x+b.width/2+q.x*z,y:b.y+b.height/2-q.z*z}}''')
        (page.touchscreen.tap if w<800 else page.mouse.click)(coords['x'],coords['y']);page.locator('#pj-entry').wait_for(state='visible')
        page.locator('#pj-car').evaluate('(el)=>{el.value=600;el.dispatchEvent(new Event("input"))}');assert page.evaluate('PBFJunctionPreview.snapshot.entryPoints.some(e=>e.vehicleDemand===600)')
        page.locator('#pj-entry-close').click();assert page.locator('#pj-drawer').is_visible();page.keyboard.press('Escape');page.wait_for_function('!document.getElementById("pj-drawer").classList.contains("open")');assert page.locator('#pj-drawer').get_attribute('inert') is not None;page.locator('#pj-settings').click()
        with page.expect_download() as d: page.locator('#pj-export').click()
        data=json.loads(Path(d.value.path()).read_text());assert data['entryPoints'][0]['vehicleDemand']==600 and data['pedestrianEntries'][0]['pedestrianDemand']==87
        assert before==page.evaluate('({x:car.x,z:car.z,t:traffic.time})')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert page.evaluate('PBFPanelState.read("junction.drawer",false)===true');page.locator('#pj-back').click();assert page.locator('#pj').is_hidden();assert page.evaluate('paused');page.locator('#pj-launch').click();page.wait_for_function('document.getElementById("pj-drawer").classList.contains("open")');page.keyboard.press('Escape');page.wait_for_function('!document.getElementById("pj-drawer").classList.contains("open")');page.keyboard.press('Escape');page.locator('#pj-launch').click();assert page.locator('#pj-drawer').get_attribute('inert') is not None;page.keyboard.press('Escape');assert page.locator('#pj').is_hidden();assert page.locator('#drawer').evaluate('(el)=>el.classList.contains("open")');page.locator('#shade').click(position={'x':5,'y':5});assert page.evaluate('!paused');assert not page.locator('#view').evaluate('(el)=>!!el.closest("[inert]")')
        page.wait_for_function('(t)=>traffic.time>t',arg=before['t']);assert not errors,errors
        print(f'PASS full host Chromium {w}x{h}: real scripts + synthetic OSM, pause/build, 4 entries, signal, 3D drag, demand, JSON, resume',flush=True)
        page.close()
    browser.close()
