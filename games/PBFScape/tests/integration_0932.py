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

# Add a second signalized intersection inside the default 50m study area.
# Existing east road is way 103 (node 3 at x=300).
fixture['elements'] += [node_xy(920,34,0,{'highway':'traffic_signals'}),node_xy(921,34,200),node_xy(922,34,-200)]
next(e for e in fixture['elements'] if e['type']=='way' and e['id']==103)['nodes']=[1,920,3]
for i,n in enumerate([921,922],930): fixture['elements'].append({'type':'way','id':i,'nodes':[920,n],'tags':{'highway':'residential','width':'8','sidewalk':'both','name':f'Side {i}'}})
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
        assert page.locator('#pj-info #pj-msg').count()==1 and page.locator('#pj-info #pj-scale').count()==1;assert not page.locator('#pj-msg').is_visible();tile=page.locator('#pj-build').bounding_box();assert abs(tile['width']-tile['height'])<2 and tile['width']>=44
        page.locator('#pj-build').click();page.wait_for_function('PBFJunctionPreview.roads.length>=4',timeout=8000)
        assert page.locator('#pj-radius').input_value()=='50'
        page.wait_for_function('PBFJunctionPreview.pickMarkers.centers.length>=2')
        page.wait_for_function('PBFJunctionPreview.pickMarkers.signals.length>=4')
        first=page.evaluate('PBFCruxFlow.controlNode'); markers=page.evaluate('PBFCruxFlow.pickMarkers.centers')
        second=next(q for q in markers if q['id']!=first)
        # Close drawer to expose map and tap second center. A real pointer event with a small jitter tests tap tolerance.
        page.keyboard.press('Escape');page.wait_for_timeout(250);assert page.locator('#pj-canvas').bounding_box()=={'x':0,'y':0,'width':w,'height':h}
        def tap(q,jitter=False):
            if w<800:
                if jitter:
                    page.evaluate("""q=>{let c=document.querySelector('#pj-canvas');let d={pointerId:95,pointerType:'touch',button:0,isPrimary:true,bubbles:true};let old=c.setPointerCapture;c.setPointerCapture=()=>{};c.dispatchEvent(new PointerEvent('pointerdown',{...d,clientX:q.x,clientY:q.y}));c.dispatchEvent(new PointerEvent('pointermove',{...d,clientX:q.x+4,clientY:q.y+3}));c.dispatchEvent(new PointerEvent('pointerup',{...d,clientX:q.x+4,clientY:q.y+3}));c.setPointerCapture=old;}""",q)
                else: page.touchscreen.tap(q['x'],q['y'])
            else: page.mouse.click(q['x'],q['y'])
        tap(second,True);page.wait_for_function('(id)=>PBFCruxFlow.controlNode===id',arg=second['id']);page.wait_for_function('document.getElementById("pj-control-status").textContent.includes("已選取")'); assert page.locator('#pj-control-section').evaluate('(e)=>e.open')
        ids=page.evaluate('PBFCruxFlow.snapshot.signalGroups.filter(g=>String(g.nodeId)===PBFCruxFlow.controlNode).map(g=>g.id)');assert len(ids)>=2
        assert page.locator('#pj-control-states button').count()==len(ids)
        page.keyboard.press('Escape');page.wait_for_timeout(250);assert page.locator('#pj-canvas').bounding_box()=={'x':0,'y':0,'width':w,'height':h}
        target=next(q for q in page.evaluate('PBFCruxFlow.pickMarkers.signals') if q['id']!=page.evaluate('PBFCruxFlow.selectedSignal') and q['id'] in ids)
        assert page.evaluate('(q)=>document.elementFromPoint(q.x,q.y)?.id==="pj-canvas"',target);tap(target);page.wait_for_function('(id)=>PBFCruxFlow.selectedSignal===id',arg=target['id'],timeout=8000);assert page.locator('#pj-control-states button[aria-pressed=true]').count()==1
        # Select signal in 3D with control section initially closed.
        page.locator('#pj-view-cycle').click();page.wait_for_timeout(100)
        if page.locator('#pj-control-section').evaluate('(e)=>e.open'):page.locator('#pj-control-section summary').click()
        page.keyboard.press('Escape');page.wait_for_timeout(250);assert page.locator('#pj-canvas').bounding_box()=={'x':0,'y':0,'width':w,'height':h}
        target=next(q for q in page.evaluate('PBFCruxFlow.pickMarkers.signals') if q['id'] not in ids)
        assert page.evaluate('(q)=>document.elementFromPoint(q.x,q.y)?.id==="pj-canvas"',target);tap(target);page.wait_for_function('(id)=>PBFCruxFlow.selectedSignal===id',arg=target['id'],timeout=8000);assert page.evaluate('PBFCruxFlow.controlNode')==str(target['nodeId'])
        # Reset preserves scene object, input profile, center and signal selection; pauses and returns to start hour.
        page.evaluate('window.__oldSnapshot=PBFCruxFlow.snapshot; window.__oldHour=PBFCruxFlow.simulation.hour;window.__oldSignal=PBFCruxFlow.selectedSignal;window.__oldCenter=PBFCruxFlow.controlNode;PBFCruxFlow.snapshot.entryPoints[0].profiles={"weekday:vehicle":[777]};PBFCruxFlow.step(100)')
        page.keyboard.press('Escape');page.wait_for_timeout(250);assert page.locator('#pj-canvas').bounding_box()=={'x':0,'y':0,'width':w,'height':h}
        tool=page.locator('#pj-quick-tools');assert tool.locator('button').count()==4
        boxes=[tool.locator('button').nth(i).bounding_box() for i in range(4)];assert all(boxes[i]['x']<boxes[i+1]['x'] for i in range(3));assert all(b['width']>=44 and b['height']>=44 for b in boxes)
        assert page.evaluate('PBFCruxFlow.speed')==2;assert page.locator('#pj-quick-speed-value').inner_text()=='2×';
        for speed in [5,10,20,50,1,2]:
            page.locator('#pj-quick-speed').click();assert page.evaluate('PBFCruxFlow.speed')==speed;assert page.locator('#pj-quick-speed-value').inner_text()==str(speed)+'×'
        page.locator('#pj-quick-run').click();assert page.evaluate('PBFCruxFlow.running');assert page.locator('#pj-quick-run').get_attribute('aria-label')=='暫停模擬'
        page.locator('#pj-quick-run').click();assert not page.evaluate('PBFCruxFlow.running')
        page.locator('#pj-quick-reset').click();assert page.evaluate('PBFCruxFlow.snapshot===__oldSnapshot && PBFCruxFlow.simulation.elapsed===0 && PBFCruxFlow.simulation.active===0 && Math.abs(PBFCruxFlow.simulation.hour-__oldHour)<.00001 && PBFCruxFlow.selectedSignal===__oldSignal && PBFCruxFlow.controlNode===__oldCenter && PBFCruxFlow.snapshot.entryPoints[0].profiles["weekday:vehicle"][0]===777 && !PBFCruxFlow.running')
        page.locator('#pj-settings').click();page.wait_for_timeout(250)
        assert page.locator('#pj-run,#pj-speed').count()==0
        assert page.locator('#pj-observe-section .tile-grid > button:not([hidden])').evaluate_all('(xs)=>xs.map(x=>x.id)')==['pj-view-cycle','pj-reset','pj-back']
        ids=['msg','scale','model-status','model-dims','topology-status','capacity','route-info','analysis-note','demand-now','ped-availability','flow-diagnostics','driving-note','sim-stats','model-run-status','curve-hint']
        for id in ids:assert page.locator('#pj-info #pj-'+id).count()==1,id
        assert not page.locator('#pj-sim-stats').is_visible()
        before=page.evaluate('({groups:PBFCruxFlow.roads.length,lanes:PBFCruxFlow.snapshot.lanes.length,peds:PBFCruxFlow.snapshot.pedestrianEntries.length})')
        assert page.evaluate('PBFCruxFlow.visibleRoads.every(g=>g.ins.length||g.outs.length)')
        assert page.locator('#pj-road-list > details').count()==page.evaluate('PBFCruxFlow.visibleRoads.length')
        page.locator('#pj-info-btn').click();page.wait_for_timeout(100);assert page.locator('#pj-sim-stats').is_visible()
        assert page.locator('#pj-info .pj-warn').evaluate_all('(xs)=>xs.every(x=>getComputedStyle(x).color===getComputedStyle(document.querySelector("#pj-sim-stats")).color)')
        page.locator('#pj-info-btn').click()
        if not page.locator('#pj-demand-section').evaluate('(e)=>e.open'):page.locator('#pj-demand-section summary').click()
        page.locator('#pj-metric').click();assert page.evaluate('PBFCruxFlow.visibleRoads.every(g=>PBFCruxFlow.snapshot.pedestrianEntries.some(e=>e.roadCode===g.id))')
        assert page.locator('#pj-road-list > details').count()==page.evaluate('PBFCruxFlow.visibleRoads.length')
        assert before==page.evaluate('({groups:PBFCruxFlow.roads.length,lanes:PBFCruxFlow.snapshot.lanes.length,peds:PBFCruxFlow.snapshot.pedestrianEntries.length})')
        # New 0.930 experiment controls: editing cycle, phase, traffic composition and a scheduled event.
        if not page.locator('#pj-control-section').evaluate('(e)=>e.open'):page.locator('#pj-control-section summary').click()
        phase=page.locator('#pj-phase-cycle');assert phase.is_enabled()
        phase.click();assert phase.locator('.tile-label').inner_text()!='—'
        duration=page.locator('#pj-phase-duration');duration.fill('16');duration.press('Tab')
        assert abs(float(duration.input_value())-16)<.01
        ci=page.locator('#pj-cycle-input');old=float(ci.input_value());ci.fill(str(old+10));ci.press('Tab');assert abs(float(ci.input_value())-(old+10))<.15
        page.locator('#pj-event-section > summary').click()
        page.locator('#pj-mix-car').fill('50');page.locator('#pj-mix-car').press('Tab');assert '汽車' in page.locator('#pj-mix-summary').inner_text()
        page.locator('#pj-event-count').fill('12');page.locator('#pj-event-delay').fill('0');page.locator('#pj-event-duration').fill('2')
        page.locator('#pj-event-add').click();assert '已加入事件' in page.locator('#pj-event-status').inner_text()
        page.evaluate('PBFCruxFlow.step(30)');page.wait_for_timeout(350)
        assert '12/12' in page.locator('#pj-event-list').inner_text()
        page.locator('#pj-save-baseline').click();assert '已保存固定時制基準' in page.locator('#pj-event-status').inner_text()
        with page.expect_download() as dl:page.locator('#pj-export-study').click()
        downloaded=dl.value.path();report=json.loads(downloaded.read_text())
        assert report['schemaVersion']==3 and report['events'][0]['released']==12 and report['baseline']['result']['mode']=='fixed'
        assert len(report['phases'])>=2 and len(report['scene']['lanes'])>0 and report['performance']
        assert not report['inputsChanged']
        page.locator('#pj-control-mode').click();assert '人工' in page.locator('#pj-control-mode').inner_text()
        page.locator('#pj-control-mode').click();assert '全感應' in page.locator('#pj-control-mode').inner_text()
        if not page.locator('#pj-sensor-section').evaluate('(e)=>e.open'):page.locator('#pj-sensor-section summary').click()
        page.locator('#pj-sensor-rest').click();assert '全紅' in page.locator('#pj-sensor-rest').inner_text()
        page.locator('#pj-det-range').fill('25');page.locator('#pj-det-range').press('Tab');assert float(page.locator('#pj-det-range').input_value())==25
        page.locator('#pj-det-delay').fill('2');page.locator('#pj-det-delay').press('Tab');assert float(page.locator('#pj-det-delay').input_value())==2
        page.locator('#pj-sensor-show').click();assert page.locator('#pj-sensor-show').get_attribute('aria-pressed')=='true'
        page.locator('#pj-ped-hurry').click();assert '一般' in page.locator('#pj-ped-hurry').inner_text()
        page.keyboard.press('Escape');page.wait_for_timeout(250)
        page.locator('#pj-quick-reset').click();assert not page.evaluate('PBFCruxFlow.running');assert float(page.locator('#pj-det-range').input_value())==25
        page.evaluate('PBFCruxFlow.step(15)');assert page.evaluate('PBFCruxFlow.simulation.signals.some(n=>n.mode==="actuated")')
        assert page.locator('#pj-info #pj-detector-status').count()==1
        page.locator('#pj-settings').click();page.wait_for_timeout(250)
        page.locator('#pj-control-mode').click();assert 'Max Pressure' in page.locator('#pj-control-mode').inner_text()
        page.locator('#pj-control-mode').click();assert 'MPC' in page.locator('#pj-control-mode').inner_text()
        if not page.locator('#pj-strategy-section').evaluate('(e)=>e.open'):page.locator('#pj-strategy-section summary').click()
        page.locator('#pj-strategy-horizon').fill('60');page.locator('#pj-strategy-horizon').press('Tab');assert float(page.locator('#pj-strategy-horizon').input_value())==60
        assert page.locator('#pj-info #pj-mpc-help').count()==1 and page.locator('#pj-info #pj-strategy-help').count()==1
        page.evaluate('PBFCruxFlow.step(20)')
        assert page.evaluate('PBFCruxFlow.simulation.signals.some(n=>n.mode==="mpc")')
        with page.expect_download() as dl2:page.locator('#pj-export-study').click()
        advanced=json.loads(dl2.value.path().read_text());assert advanced['strategy']['horizon']==60 and advanced['mode']=='mpc' and advanced['evaluation']
        assert advanced['schemaVersion']==3
        assert not errors,errors
        print(f'PASS CruxFlow {w}x{h}: prior regression + 0.932 phase timing, cycle, event, mix, baseline and JSON download',flush=True);page.close()
    browser.close()
