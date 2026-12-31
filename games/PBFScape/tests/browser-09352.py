"""Offline integration of permissive signals and reversible road widening.

CHROMIUM_PATH=/path/to/chromium python -B tests/browser-09352.py --output browser.json
Use --legacy --root ../v10 to test only the preceding package.
Use --upgrade-from ../v10 to train an old DQN model in a fresh desktop context
and check it after switching versions without clearing the model store.
The map is synthetic. One #167 motorcycle starts at a standstill 30 cm before
the line to isolate admission from queue dynamics. Only observation hooks,
input data and initial state are supplied. No controller, renderer or vehicle
physics is substituted. For software WebGL use --webgl.
"""
import argparse
from hashlib import sha256
import json
import math
import os
from pathlib import Path
import sys

sys.dont_write_bytecode = True
from playwright.sync_api import sync_playwright
from browser_09337 import BASE, OBSERVE, SIZES, fixture, offline

ANGLES = [270, 338, 90, 158]


def junction():
    city = fixture(False)
    city['elements'] = [e for e in city['elements'] if e['id'] != 902]
    for e in city['elements']:
        if e['type'] == 'way':
            e['tags'].update(sidewalk='no', lanes='2')
        elif e['id'] != 1:
            t = math.radians(ANGLES[e['id'] - 2])
            e.update(lat=23 + 300 * math.cos(t) / 111195,
                     lon=120 + 300 * math.sin(t) / (111320 * .9205))
    return city


PROBE = """()=>{
 const cf=PBFCruxFlow,j=cf.snapshot,s=testSim,S=PBFJunctionSimulation;
 const check=(a,m)=>{if(!a)throw Error(m)};
 check(!cf.running && s.stats().elapsed===0 && s.signalMode==='mpc' &&
     cf.pedestrianMode==='none' && document.querySelector('#pj-seed').value==='417',
     'MPC, no pedestrians, seed 417, reset before probe');
 for(const e of j.entryPoints)e.profiles={
    'weekday:vehicle':Array(97).fill(0),'weekday:bicycle':Array(97).fill(0)};
 const group=id=>j.signalGroups.find(g=>g.id===id);
 const g=group('SG3'),m=j.movements.find(m=>m.turn==='left'&&g.movementIds.includes(m.id));
 const [entryId,rs]=[...s.routes].find(([id,rs])=>rs.some(r=>r.zones[0].movementId===m.id));
 const route=rs.find(r=>r.zones[0].movementId===m.id),z=route.zones[0];
 const [width,length,height,target]=S.sizes.motorcycle;
 const progress=z.stop-length/2-.30,pose=S.pose(route.path,progress);
 const a={id:167,type:'motorcycle',route,width,length,height,target,metric:'vehicle',
          entryId,speed:0,lateral:0,wait:0,pose,progress};
 s.agents.push(a);
 window.bike={a,s,g,m,z};
 const lamps=()=>j.signalGroups.map(g=>({id:g.id,main:s.mainSignal(g),
    moves:g.movementIds.map(id=>[id,j.movements.find(m=>m.id===id).turn,s.movementState(g,id)])}));
 const before=lamps();
 cf.step(1);
 check(s.agents.length===1,'probe must be alone');
 const rows=Array.from(document.querySelectorAll('#pj-control-states .pj-phase-row'),
    b=>({text:b.textContent,color:b.querySelector('.pj-phase-dot').style.backgroundColor}));
 return {entryId,exitId:route.exitId,movement:m.id,lane:m.fromLane,
    before,after:lamps(),rows,phase:cf.simulation.signals[0].active,
    phaseText:document.querySelector('#pj-phase-cycle').textContent,
    reason:a.blockReason,speed:a.speed,controller:s.signalMode};
}"""

CLEAR = """()=>{
 const {a,s,g,m,z}=bike, cf=PBFCruxFlow;
 let t=null,exit=null;
 for(let tick=2;tick<=1200;tick++){
   s.step(1,false);
   if(s.agents.some(b=>b!==a))throw Error('extra vehicle');
   if(!t&&a.progress+a.length/2>z.stop+1e-7){
      t=tick/10;
      if(s.movementState(g,m.id)!=='green')throw Error('crossed on non-green');
   }
   if(!s.agents.includes(a)){exit=tick/10;break;}
 }
 return {crossSec:t,exitSec:exit,totalWait:+a.wait.toFixed(2),incidents:s.stats().incidents};
}"""

GEOMETRY = """()=>{
 const cf=PBFCruxFlow,j=cf.snapshot;
 return {lanes:j.lanes.length,widths:j.roads.map(r=>r.width),
   mode:j.trafficMode||null,running:cf.running,elapsed:cf.simulation.elapsed,
   sourceWidths:cruxPayload.source.roads.map(r=>r.width),
   groups:j.signalGroups.map(g=>[g.id,g.movementIds.length]),
   options:['road-width','traffic-rule'].map(id=>{
      const button=document.getElementById('pj-'+id);
      return button&&{pressed:button.getAttribute('aria-pressed'),choice:button.dataset.rule||button.dataset.width};
   }),
   note:document.querySelector('#pj-rule-note')?.textContent,
   road:document.querySelector('#pj-road-width')?.textContent,
   signals:document.querySelector('#pj-traffic-rule')?.textContent};
}"""

OBSERVE_MAP = """()=>{
  const C=PBFJunctionCore,P=C.projection;
  C.projection=(...args)=>(window.liveProjection=P(...args));
  const ctx=document.querySelector('#pj-canvas').getContext('2d'),text=ctx.fillText;
  window.drawLog=[];
  ctx.fillText=function(...args){drawLog.push(args[0]);return text.apply(this,args);};
}"""


def exercise(browser, root, width, height, legacy):
    touch = width <= 1024
    page = browser.new_page(viewport=dict(width=width, height=height), has_touch=touch,
                            is_mobile=touch, service_workers='block')
    page.set_default_timeout(int(os.getenv('CRUX_TEST_TIMEOUT', '80000')))
    page.route('**/*', lambda r: offline(root, r))
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('dialog', lambda d: (errors.append(d.message), d.dismiss()))
    result = dict(size=[width,height], touch=touch, cases=[])

    def click(selector):
        loc = page.locator(selector)
        loc.tap() if touch else loc.click()

    def drawer(show):
        opened = not page.locator('#pj-drawer').evaluate('d=>d.inert')
        if opened == show:
            return
        if show:
            click('#pj-settings')
        elif touch:
            page.touchscreen.tap(8, height//2)
        else:
            page.keyboard.press('Escape')
        page.wait_for_function('o=>document.querySelector("#pj-drawer").inert!==o', arg=show)

    def expand(selector):
        if not page.locator(selector).evaluate('e=>e.open'):
            click(selector + ' > summary')

    def build():
        page.wait_for_url(BASE+'cruxflow/index.html')
        page.wait_for_function('!!window.PBFCruxFlow && !document.querySelector("#pj").hidden')
        page.evaluate(OBSERVE)
        page.evaluate(OBSERVE_MAP)
        drawer(True)
        expand('#pj-scene-section')
        click('#pj-build')
        page.wait_for_function('PBFCruxFlow.running')
        drawer(False)
        click('#pj-quick-reset')

    def verify_geometry(wide, permissive):
        d = page.evaluate(GEOMETRY)
        print(width,'geometry',d,flush=True)
        assert not d['running'],d
        assert d['lanes']==(16 if wide else 8),d
        assert d['sourceWidths']==[8]*4,d
        assert len(d['widths'])==4 and all((x>8 if wide else x==8) for x in d['widths']),d
        assert len(d['groups'])==4,d
        if not legacy:
            assert (d['mode']=='permissive')==permissive,d
            assert d['road'] and d['signals'],d
            assert d['options']==[
                {'pressed':str(wide).lower(),'choice':'wide' if wide else 'original'},
                {'pressed':str(permissive).lower(),'choice':'permissive' if permissive else 'directional'}],d
            if wide:
                assert '加寬 4 段' in d['note'],d
        return d

    def toggle(selector):
        drawer(True)
        expand('#pj-sim-section')
        click('#pj-'+selector)
        assert page.locator('#pj-'+selector).evaluate(
            'e=>e.scrollWidth<=e.clientWidth+1 && e.clientHeight>=40')
        assert page.locator('#pj-drawer').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        assert page.evaluate('!PBFCruxFlow.running')

    def case(wide, permissive):
        drawer(True)
        expand('#pj-sim-section')
        for i in range(3):
            if page.evaluate("PBFCruxFlow.pedestrianMode==='none'"):
                break
            click('#pj-ped-mode')
        expand('#pj-control-section')
        for i in range(6):
            if page.evaluate("testSim.signalMode==='mpc'"):
                break
            click('#pj-control-mode')
        drawer(False)
        click('#pj-quick-reset')
        data = verify_geometry(wide, permissive)
        assert data['elapsed']==0
        page.evaluate('drawLog.length=0')
        run = page.evaluate(PROBE)
        run['geometry'] = data
        print(width,'probe',run,flush=True)
        for lamps in [run['before'],run['after']]:
            assert len(lamps)==4
            for g in lamps:
                on = g['id'] in ['SG1','SG3']
                assert g['main']==('green' if on else 'red'),g
                assert set(x[1] for x in g['moves'])=={'through','left','right'},g
                for _,turn,lamp in g['moves']:
                    assert lamp==('green' if on and (permissive or turn=='through') else 'red'),g
        assert len(run['rows'])==4
        for row in run['rows']:
            sg = row['text'][:3]
            assert row['color']==('rgb(34, 197, 94)' if sg in ['SG1','SG3'] else 'rgb(239, 68, 68)'),row
        page.wait_for_function("drawLog.some(v=>typeof v==='string'&&v.includes('SG3'))")
        run['canvas'] = page.evaluate('Array.from(new Set(drawLog)).filter(v=>typeof v==="string"&&v.length<65).slice(-30)')
        if permissive:
            assert 'SG1↔SG3' in run['phaseText'],run
            for sg in ['SG1','SG3']:
                assert any('↔ '+sg in t and '左轉' in t and '直行' in t and '右轉' in t
                           for t in run['canvas']),run['canvas']
        xy=page.evaluate("""()=>{
          const r=document.querySelector('#pj-canvas').getBoundingClientRect();
          const point=liveProjection.project(bike.a.pose);
          return [point.x+r.left,point.y+r.top];
        }""")
        assert 0<xy[0]<width and 0<xy[1]<height,xy
        (page.touchscreen.tap if touch else page.mouse.click)(*xy)
        page.wait_for_function('document.querySelector("#pj-agent-section").open',timeout=7000)
        # Drawer visibility and selected-agent details need not update in one frame.
        page.wait_for_function('document.querySelector("#pj-agent-info").innerText.trim().startsWith("#167 · ")',
                               timeout=7000)
        msg=page.locator('#pj-agent-info').inner_text()
        print(width,'observed',repr(msg),flush=True)
        assert '#167 · 機車' in msg and 'SG3' in msg and '左轉' in msg,msg
        assert ('綠燈' if permissive else '紅燈') in msg,msg
        if permissive:
            assert '對向連動 SG3 ↔ SG1' in msg,msg
        assert page.locator('#pj-agent-info').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        run['observed']=msg
        drawer(False)
        clear=page.evaluate(CLEAR)
        print(width,'cleared',clear,flush=True)
        assert clear['crossSec'] is not None and clear['exitSec'] is not None and not clear['incidents'],clear
        if permissive:
            assert clear['crossSec']<=10 and run['speed']>0 and run['reason']!='紅燈',clear
        else:
            assert run['speed']==0 and run['reason']=='紅燈' and clear['totalWait']>0,clear
        run['result']=clear
        result['cases'].append(run)

    page.goto(BASE+'index.html')
    page.wait_for_function('!!window.driveLab')
    page.evaluate('data=>driveLab.load(data)',junction())
    page.wait_for_function('!driveLab.scene.empty')
    page.evaluate('driveLab.pause(true);car.x=car.z=0')
    click('#settings')
    click('details:has(#raceCycles) > summary')
    click('#pj-launch')
    build()
    result['version']=page.evaluate('PBFCruxVersion.version')
    assert result['version']==('0.935.1' if legacy else '0.935.5')
    result['renderer']=page.evaluate('PBFCruxFlow.renderer.state')
    case(False,not legacy)
    if not legacy:
        toggle('traffic-rule')
        case(False,False)
        toggle('road-width')
        verify_geometry(True,False)
        page.reload()
        build()
        result['reloaded']=verify_geometry(True,False)
        toggle('traffic-rule')
        case(True,True)
        toggle('road-width')
        result['restored']=verify_geometry(False,True)
        drawer(False)
        click('#pj-quick-reset')
        page.evaluate('PBFCruxFlow.step(5)')
        assert abs(page.evaluate('PBFCruxFlow.simulation.elapsed')-.5)<1e-6
    drawer(True)
    click('#pj-back')
    page.wait_for_url(BASE+'index.html')
    page.wait_for_function('window.driveLab && !driveLab.scene.empty && !CruxTransfer.token()')
    assert page.evaluate('driveLab.scene.roads.length===4&&driveLab.scene.roads.every(r=>r.width===8)')
    page.close()
    assert not errors,errors
    result.update(errors=errors, returnedToOriginal=True)
    return result


def upgrade(browser, source, old):
    """Train 0.935.1, change code served to the same context and test selection."""
    from runpy import run_path
    ai=run_path(str(Path(__file__).with_name('ai-0934.py')))
    ctx=browser.new_context(viewport=dict(width=1366,height=768),service_workers='block')
    current=old
    ctx.route('**/*',lambda route:offline(current,route))
    p=ctx.new_page()
    p.set_default_timeout(30000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    def expand(s):
        if not p.locator(s).evaluate('e=>e.open'):
            p.click(s+' > summary')
    def build(version):
        p.wait_for_function('!!window.PBFCruxFlow && !document.querySelector("#pj").hidden')
        assert p.evaluate('PBFCruxVersion.version')==version
        if p.locator('#pj-drawer').evaluate('d=>d.inert'):
            p.click('#pj-settings')
        expand('#pj-scene-section')
        p.click('#pj-build')
        p.wait_for_function('PBFCruxFlow.running && PBFCruxFlow.simulation.signals.length === 2')
        expand('#pj-ai-section')
        expand('#pj-ai-section > details:has([data-ai-storage])')
    def fingerprint():
        payload=p.evaluate("""async ()=> {
           const read=q=>new Promise((ok,fail)=>{
             q.onsuccess=()=>ok(q.result); q.onerror=()=>fail(q.error);
           });
           const db=await read(indexedDB.open('CruxFlow-DQN',1));
           try{
             const store=db.transaction('checkpoints').objectStore('checkpoints');
             return await read(store.getAll(IDBKeyRange.bound('auto:1:','auto:1;',false,true)));
           }finally{db.close()}
        }""")
        assert len(payload)==1
        return sha256(payload[0].encode('utf-8')).hexdigest()
    def state():
        p.wait_for_function(r"""()=>/1 \/ 96/.test(document.querySelector('[data-ai-storage]').textContent)
            && !document.querySelector('[data-ai-status]').textContent.includes('讀取')""")
        s=p.evaluate("""()=>{
          const cf=PBFCruxFlow,j=cf.snapshot;
          return {version:PBFCruxVersion.version,lanes:j.lanes.length,rule:j.trafficMode||null,
            modes:cf.simulation.signals.map(q=>q.mode),
            storage:document.querySelector('[data-ai-storage]').textContent,
            status:document.querySelector('[data-ai-status]').textContent};
        }""")
        s['fingerprint']=fingerprint()
        print('migration',s,flush=True)
        return s
    p.goto(BASE+'index.html')
    p.wait_for_function('!!window.driveLab')
    p.evaluate('data=>driveLab.load(data)',ai['two_junctions']())
    p.wait_for_function('!driveLab.scene.empty')
    p.evaluate('driveLab.pause(true); car.x=car.z=0')
    p.click('#settings')
    p.click('details:has(#raceCycles) > summary')
    p.click('#pj-launch')
    p.wait_for_url(BASE+'cruxflow/index.html')
    build('0.935.1')
    for name,value in ai['TRAINING'].items():
        p.fill('[data-ai-field="'+name+'"]',str(value))
    if p.get_attribute('[data-ai="random"]','aria-pressed')=='true':
        p.click('[data-ai="random"]')
    with p.expect_worker():
        p.click('[data-ai="start"]')
    p.wait_for_function("""()=>document.querySelector('[data-ai-status]').textContent.includes('已自動儲存')""",
                        timeout=120000)
    states=[state()]
    current=source
    p.reload()
    build('0.935.5')
    states.append(state())
    for key in ['traffic-rule','road-width','road-width','traffic-rule']:
        expand('#pj-sim-section')
        p.click('#pj-'+key)
        states.append(state())
    ctx.close()
    assert not errors,errors
    assert len({s['fingerprint'] for s in states})==1
    assert [s['rule'] for s in states]==[None,'permissive','directional','directional','directional','permissive']
    assert states[3]['lanes']>states[2]['lanes']
    assert [s['modes'] for s in states]==[['dqn','fixed'] if i in (0,2,4) else ['fixed','fixed'] for i in range(6)]
    return dict(states=states,errors=errors,training=ai['TRAINING'])


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--upgrade-from',type=Path, help='also test IndexedDB against v0.935.1')
    ap.add_argument('--legacy',action='store_true')
    ap.add_argument('--webgl',action='store_true')
    ap.add_argument('--root',type=Path,default=Path(__file__).resolve().parent.parent)
    ap.add_argument('--output',type=Path)
    ap.add_argument('--width',type=int,action='append',choices=[w for w,h in SIZES])
    args=ap.parse_args()
    if args.legacy and args.upgrade_from:
        ap.error('--legacy and --upgrade-from are mutually exclusive')
    source=args.root.resolve()
    files=['bridge.js','core.js','simulation.js','version.js']
    def hashes():
        return {f:sha256((source/'junction'/f).read_bytes()).hexdigest() for f in files}
    with sync_playwright() as p:
        options=['--use-angle=swiftshader','--enable-unsafe-swiftshader'] if args.webgl else ['--disable-webgl','--disable-gpu']
        browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=options)
        result=dict(chromium=browser.version,hashes=hashes(),seed=417,angles=ANGLES,runs=[])
        if args.upgrade_from:
            result["migration"]=upgrade(browser,source,args.upgrade_from.resolve())
        for w,h in SIZES:
            if not args.width or w in args.width:
                result['runs'].append(exercise(browser,source,w,h,args.legacy))
        browser.close()
    assert result['hashes']==hashes(), 'source changed during test'
    if args.output:
        args.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print('PASS',result['chromium'],[r['size'] for r in result['runs']],flush=True)

if __name__=='__main__':
    main()
