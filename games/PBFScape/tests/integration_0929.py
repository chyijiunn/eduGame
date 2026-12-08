from pathlib import Path
import json, mimetypes, os, re
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
BASE='https://test.invalid/eduGame/games/PBFScape/'
fixture={'elements':[{'type':'node','id':1,'lat':23,'lon':120,'tags':{'highway':'traffic_signals'}}]}
for i,(dx,dz) in enumerate([(0,300),(300,0),(0,-300),(-300,0)],2):
    fixture['elements'] += [{'type':'node','id':i,'lat':23+dz/111195,'lon':120+dx/(111320*.9205)},{'type':'way','id':100+i,'nodes':[1,i],'tags':{'highway':'residential','width':'8','sidewalk':'both','name':f'Road {i}'}}]
fixture['elements'] += [{'type':'node','id':900,'lat':23+280/111195,'lon':120,'tags':{'amenity':'school'}},{'type':'node','id':901,'lat':23,'lon':120+280/(111320*.9205),'tags':{'tourism':'attraction'}}]
fixture['elements'].append({'type':'node','id':902,'lat':23+30/111195,'lon':120,'tags':{'highway':'crossing','crossing':'marked'}})
def node_xy(i,x,z,tags=None):
    return {'type':'node','id':i,'lat':23+z/111195,'lon':120+x/(111320*.9205),'tags':tags or {}}
fixture['elements'] += [node_xy(2000,10,20),node_xy(2001,25,20),node_xy(2002,25,35),node_xy(2003,10,35),node_xy(2004,10,27,{'entrance':'main'}),{'type':'way','id':2005,'nodes':[2000,2001,2002,2003,2004,2000],'tags':{'building':'school'}}]
fixture['simDrivePackage']={'name':'Synthetic integration intersection'}
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    for w,h in ([(int(v.split("x")[0]),int(v.split("x")[1])) for v in os.environ["PBF_TEST_SIZES"].split(",")] if os.environ.get("PBF_TEST_SIZES") else [(1366,768),(390,844),(768,1024),(1024,768)]):
        page=browser.new_page(viewport={'width':w,'height':h},accept_downloads=True,has_touch=w<800)
        errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
        def serve(route):
            url=route.request.url.split('?')[0]
            if url==BASE: url+='index.html'
            if url.endswith('/libs/jscad/jscad-modeling.min.js'):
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
        page.locator('#pj-build').click();page.wait_for_function('PBFJunctionPreview.roads.length>=4',timeout=8000)
        page.wait_for_function('PBFJunctionModels.ready',timeout=8000);assert page.evaluate('PBFJunctionPreview.snapshot.entryPoints.some(e=>e.sourceEstimate.featureCount>0)')
        assert page.locator('.pj-road-details[open]').count()==1
        assert page.evaluate('PBFJunctionPreview.snapshot.signalGroups.every(g=>Number.isFinite(g.faceYaw)&&g.stopLineIds.length>0)')
        assert page.locator('#pj-capacity').count()==1
        assert page.evaluate('PBFJunctionPreview.snapshot.pedestrianLinks.some(l=>l.isCrossing)');assert page.evaluate('PBFJunctionPreview.snapshot.portals.some(p=>p.source==="OSM entrance")');assert not page.locator('#pj-walks').is_checked();assert page.locator('#pj-agent-section').count()==1
        assert page.evaluate('PBFJunctionPreview.snapshot.metadata.drivingSide==="right"')
        page.locator('.pj-road-details > summary').filter(has_text='Road').nth(1).click(timeout=5000);assert page.locator('.pj-road-details[open]').count()==1
        page.locator('#pj-time-demand').fill('1400',timeout=5000);page.locator('#pj-time-demand').press('Tab');assert page.evaluate('PBFJunctionPreview.snapshot.entryPoints.some(e=>e.profiles?.["weekday:vehicle"]?.some(v=>v===1400))')
        curve=page.locator('#pj-curve');curve.scroll_into_view_if_needed();b=curve.bounding_box();assert b and b['height']>=160
        layout=page.evaluate("""()=>{let a=document.querySelector('#pj-curve').getBoundingClientRect(),b=document.querySelector('#pj-time-gradient').getBoundingClientRect();return {ax:a.x,ar:a.right,ab:a.bottom,bx:b.x,br:b.right,by:b.y,legend:!!document.querySelector('#pj-legend'),curvePos:getComputedStyle(document.querySelector('#pj-curve')).position}}""")
        assert abs(layout['bx']-layout['ax']-36)<2 and abs(layout['ar']-layout['br']-8)<2 and layout['by']>=layout['ab'] and not layout['legend'] and layout['curvePos']=='static',layout
        assert page.locator('#pj-flow-diagnostics').count()==1
        page.mouse.move(b['x']+b['width']*.42,b['y']+25);page.mouse.down();page.mouse.move(b['x']+b['width']*.60,b['y']+47,steps=8);page.mouse.up()
        assert page.evaluate('PBFJunctionPreview.snapshot.entryPoints.some(e=>e.profiles?.["weekday:vehicle"]?.filter(v=>Number.isFinite(v)).length>5)')
        page.locator('#pj-day').click(timeout=5000);assert '週末' in page.locator('#pj-day').inner_text();page.locator('#pj-day').click()
        page.locator('#pj-scenario').click();assert '通勤' in page.locator('#pj-scenario').inner_text()
        page.locator('#pj-metric').click();assert '人流' in page.locator('#pj-metric').inner_text();page.locator('#pj-metric').click();page.locator('#pj-metric').click()
        page.locator('#pj-speed').click();assert '2×' in page.locator('#pj-speed').inner_text()
        page.locator('#pj-visual').click();assert page.locator('#pj-stage').evaluate('(el)=>getComputedStyle(el).visibility')=='hidden'
        st=page.evaluate('PBFJunctionPreview.step(1200)');assert st['requested']>0 and st['spawned']>0 and st['elapsed']>119,st
        page.locator('#pj-visual').click();page.locator('#pj-view-cycle').click();assert page.evaluate('PBFJunctionPreview.mode')=='3D';page.wait_for_timeout(250);assert page.evaluate('PBFJunctionPreview.renderLOD.flat===0 && PBFJunctionPreview.renderLOD.mesh+PBFJunctionPreview.renderLOD.solid>0');page.locator('#pj-view-cycle').click()
        assert page.locator('#pj-demand-ui #pj-timebar').count()==1;assert page.locator('#pj-timebar').is_visible();assert '人流入口' in page.locator('#pj-ped-availability').inner_text();page.keyboard.press('Escape');page.wait_for_timeout(250);assert not page.locator('#pj-timebar').is_visible();page.locator('#pj-settings').click();page.wait_for_timeout(250);assert page.locator('#pj-timebar').is_visible()
        page.locator('#pj-time-slider').evaluate('(el)=>{el.value=720;el.dispatchEvent(new Event("input"));el.dispatchEvent(new Event("change"))}');assert page.evaluate('Math.abs(PBFJunctionPreview.simulation.hour-12)<.001 && PBFJunctionPreview.simulation.active===0')
        # Manual phase controls operate without resetting agents or bypassing clearance.
        section=page.locator('#pj-control-section')
        if not section.evaluate('(e)=>e.open'): section.locator('summary').click()
        page.locator('#pj-control-mode').click();assert '人工' in page.locator('#pj-control-mode').inner_text()
        page.locator('#pj-control-group').click();page.locator('#pj-control-green').click()
        state=page.evaluate('PBFJunctionPreview.simulation.signals[0]');assert state['target']!=state['active'],state
        st=page.evaluate('PBFJunctionPreview.step(101)');assert st['signals'][0]['stage']=='green',st
        page.locator('#pj-control-red').click();st=page.evaluate('PBFJunctionPreview.step(110)');assert st['signals'][0]['allRed'],st
        page.locator('#pj-control-mode').click();assert '固定' in page.locator('#pj-control-mode').inner_text()
        page.locator('#pj-model-section summary').click();page.locator('#pj-model-open').click();page.wait_for_function('PBFJunctionPreview.model?.id==="car"',timeout=5000);page.locator('#pj-model-back').click()
        with page.expect_download() as d:page.locator('#pj-export').click()
        data=json.loads(Path(d.value.path()).read_text());assert data['metadata']['schemaVersion']==3 and len(data['roadGroups'])>=4 and 'simulationSettings' in data
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.locator('#pj-back').click();assert page.locator('#pj').is_hidden();assert not errors,errors
        print(f'PASS 0.929 full host {w}x{h}: GIS, country, connected crossing, curve pointer editing, 3D LOD, map accordions, demand, tiles, headless simulation, seek, synthetic JSCAD API, export, return',flush=True)
        page.close()
    browser.close()
