"""Exercise live model queues, projected arrows, selection and reset. Synthetic data only."""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_09337 import offline, BASE, fixture, OBSERVE

def exercise(browser, w, h, shot=None):
    root=Path(__file__).resolve().parent.parent
    touch=w<800
    page=browser.new_page(viewport=dict(width=w,height=h),has_touch=touch,is_mobile=touch,service_workers='block')
    errors=[]
    page.on('pageerror',lambda e: (errors.append(str(e)),print('ERROR',e,flush=True)))
    page.route('**/*',lambda route: offline(root,route))
    if os.environ.get('JSCAD_MODELING'):
        page.route('**/libs/jscad/jscad-modeling.min.js',lambda r:r.fulfill(path=os.environ['JSCAD_MODELING'],content_type='application/javascript'))
    def click(selector):
        ctl=page.locator(selector)
        ctl.tap() if touch else ctl.click()
    def tap(x,y):
        page.touchscreen.tap(x,y) if touch else page.mouse.click(x,y)
    page.goto(BASE+'index.html')
    page.wait_for_function('!!window.driveLab')
    page.evaluate('data=>driveLab.load(data)',fixture(True))
    page.wait_for_function('!driveLab.scene.empty')
    page.evaluate('driveLab.pause(true);car.x=car.z=0')
    click('#settings')
    click('details:has(#raceCycles) > summary')
    click('#pj-launch')
    page.wait_for_url(BASE+'cruxflow/index.html')
    page.wait_for_function('!!window.PBFCruxFlow&&!document.querySelector("#pj").hidden')
    click('#pj-build')
    page.wait_for_function('PBFCruxFlow.running')
    if os.environ.get('JSCAD_MODELING'):
        page.wait_for_function('PBFJunctionModels.ready')
    page.keyboard.press('Escape')
    page.evaluate(OBSERVE)
    click('#pj-quick-reset')
    page.evaluate("""()=>{
      const j=PBFCruxFlow.snapshot;
      for(const e of j.entryPoints)e.profiles={'weekday:vehicle':Array(97).fill(0),'weekday:bicycle':Array(97).fill(0)};
      for(const e of j.pedestrianEntries){
        e.profiles={'weekday:pedestrian':Array(97).fill(0)};
        if(testSim.pedestrianRoutes.get(e.id)?.length)
          testSim.scheduleEvent({entryId:e.id,metric:'pedestrian',start:0,duration:10,count:6});
      }
      PBFCruxFlow.step(245)
    }""")
    page.wait_for_function("PBFCruxFlow.annotations.some(a=>a.kind==='queue')",timeout=4500)
    def read():
        page.evaluate("() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done())))")
        return page.evaluate('PBFCruxFlow.annotations')
    def snap(name):
        if shot:page.screenshot(path=str(Path(shot)/f'{w}-{name}.png'))
    def close():
        page.keyboard.press('Escape')
        page.wait_for_timeout(350)
    def clickbox(item):
        b=item['box']
        tap(b['x']+b['w']/2,b['y']+b['h']/2)
    def view():
        click('#pj-settings')
        click('#pj-view-cycle')
        close()
    spots=read()
    snap('top')
    assert sum(x['kind']=='signal' for x in spots)==4
    assert {x['source'] for x in spots if x['kind']=='signal'}=={'北','東','南','西'}
    group=next(x for x in spots if x['kind']=='queue')
    assert group['title'].endswith(str(len(group['ids']))+'人')
    clock=page.evaluate("id=>testSim.agents.find(a=>a.id===id).queueSeconds",group['id'])
    clickbox(group)
    page.wait_for_function("document.querySelector('#pj-agent-section').open",timeout=3000)
    desc=page.locator('#pj-agent-info').text_content()
    print(w,group,desc,flush=True)
    assert '#'+str(group['id'])+' ·' in desc and f'{clock:.1f} 秒' in desc
    assert page.evaluate('!PBFCruxFlow.running')
    close()
    if not touch:
        page.mouse.move(w/2,h/2)
        page.mouse.wheel(0,-670)
        page.wait_for_timeout(350)
    view()
    spots=read()
    snap('slant')
    assert page.evaluate('PBFJunctionModels.ready && PBFCruxFlow.renderLOD.mesh>0') if os.environ.get('JSCAD_MODELING') else True
    print('PAINT',w,page.evaluate('''() => ({
      agents:PBFCruxFlow.agents.length,mesh:PBFCruxFlow.renderLOD.mesh,ms:PBFCruxFlow.performance.render,
      elapsed:PBFCruxFlow.simulation.elapsed
    })'''),flush=True)
    lights=[s for s in spots if s['kind']=='signal']
    assert len(lights)==4 and sum(s['front'] for s in lights)==2,lights
    light=next(s for s in lights if not s['active'] and s.get('arrows'))
    v=light['arrows'][0]
    tap((v['a']['x']+v['b']['x'])/2,(v['a']['y']+v['b']['y'])/2)
    page.wait_for_function('id=>PBFCruxFlow.selectedSignal===id',arg=light['id'],timeout=3000)
    status=page.locator('#pj-control-status').text_content()
    assert light['node'] in status and ('面向'+light['source']+'側來車') in status,status
    close()
    if not touch:
        page.mouse.move(100,180)
        page.mouse.down()
        page.mouse.move(100+3.14159/.008,180,steps=7)
        page.mouse.up()
        page.wait_for_timeout(350)
        reverse=read()
        snap('reverse')
        for s in lights:
            t=next(t for t in reverse if t.get('id')==s['id'] and t['kind']=='signal')
            assert t['front']!=s['front'] and t['source']==s['source']
            if t['arrows'] and s['arrows']:
                delta=lambda a,b:a['b'][b]-a['a'][b]
                assert sum(delta(s['arrows'][0],k)*delta(t['arrows'][0],k) for k in 'xy')<0
    click('#pj-settings')
    if not page.locator('#pj-layer-section').evaluate('x=>x.open'):click('#pj-layer-section > summary')
    click('#pj-queues-tile')
    page.wait_for_function("!PBFCruxFlow.annotations.some(a=>a.kind==='queue')")
    click('#pj-queues-tile')
    page.wait_for_function("PBFCruxFlow.annotations.some(a=>a.kind==='queue')")
    close()
    click('#pj-quick-reset')
    page.wait_for_function("!PBFCruxFlow.annotations.some(a=>a.kind==='queue')")
    assert not page.evaluate('PBFCruxFlow.agents.length')
    assert not errors,errors
    print('PASS', w,h, 'queue, model time, 3D faces, lane arrow, controller, toggle, reset',flush=True)
    page.close()

if __name__=='__main__':
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,
            args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        print('Chromium',browser.version,flush=True)
        for w,h in [(1366,768),(390,844)]:
            exercise(browser,w,h,sys.argv[1] if len(sys.argv)>1 else None)
        browser.close()
