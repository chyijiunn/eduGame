"""Offline CruxFlow same-lane rear gap and oncoming-turn regression.

From the candidate root, set CHROMIUM_PATH to a local Chromium executable.
python -B tests/browser-09353.py --legacy --root ../v11 --output baseline.json
python -B tests/browser-09353.py --upgrade-from ../v11 --output canvas.json
python -B tests/browser-09353.py --webgl --output webgl.json

A fresh offline site loads a synthetic four-way via PBFScape and IndexedDB.
The real UI builds and resets the CruxFlow simulation. The fixture supplies
only the initial positions and removes random demand. Probe hooks observe
the active instance and the screen projection. No traffic code is replaced.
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


PROBE="""({kind,mode,gap})=>{
 const cf=PBFCruxFlow,j=cf.snapshot,s=testSim,S=PBFJunctionSimulation;
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 check(!cf.running&&s.stats().elapsed===0&&s.signalMode===mode&&cf.pedestrianMode==='none'
       &&document.querySelector('#pj-seed').value==='417','controller/mode/reset/seed');
 for(const e of j.entryPoints)e.profiles={
   'weekday:vehicle':Array(97).fill(0),'weekday:bicycle':Array(97).fill(0)};
 const cars=[], elapsedStop={},firstGreen={},firstEntry={},firstExit={};
 let tick=0,mutual=0,chain=0;
 const place=(id,group,turn,type,dist)=>{
  const g=j.signalGroups.find(g=>g.id===group);
  const m=j.movements.find(m=>m.turn===turn&&g.movementIds.includes(m.id));
  const [entryId,rs]=[...s.routes].find(([id,rs])=>rs.some(r=>r.zones[0].movementId===m.id));
  const route=rs.find(r=>r.zones[0].movementId===m.id),z=route.zones[0];
  const [width,length,height,target]=S.sizes[type],progress=z.stop-length/2-dist,pose=S.pose(route.path,progress);
  const a={id,type,route,width,length,height,target,metric:type==='bicycle'?'bicycle':'vehicle',
      entryId,speed:0,lateral:0,wait:0,pose,progress};
  s.agents.push(a);
  cars.push({a,z,g,m});
  return a;
 };
 const lead=kind==='chain'?place(8,'SG1','left','car',.30):kind==='left'?place(8,'SG4','left','car',.30):place(3,'SG1','through','car',.30);
 const rear=kind==='chain'?place(4,'SG1','through','bicycle',.30+lead.length+gap):kind==='left'?place(9,'SG4','through','motorcycle',.30+lead.length+gap):
                           place(4,'SG1','through','bicycle',.30+lead.length+gap);
 const opposing=kind==='through'?place(6,'SG3','left','car',.30):null;
 if(kind==='chain'){
   place(10,'SG1','through','car',.30+lead.length+gap+rear.length+.55);
   place(6,'SG3','through','car',.30);
 }
 const measured=Math.hypot(lead.pose.x-rear.pose.x,lead.pose.z-rear.pose.z)-(lead.length+rear.length)/2;
 check(Math.abs(measured-gap)<1e-5,'wrong gap '+measured);
 const status=()=>cars.map(({a,z,g,m})=>({id:a.id,type:a.type,entry:a.entryId,exit:a.route.exitId,
  movement:m.turn,group:g.id,lamp:s.movementState(g,m.id),reason:a.blockReason||null,blockedBy:a.blockerId??null,
  section:a.blockSection||null,velocity:+a.speed.toFixed(5),queue:+(a.queueSeconds||0).toFixed(2),
  bumper:+(z.stop-a.progress-a.length/2).toFixed(5)}));
 const intersects=(a,b)=>{
   const dx=a.pose.x-b.pose.x,dz=a.pose.z-b.pose.z;
   for(const v of [a,b])for(const t of [v.pose.yaw,v.pose.yaw+Math.PI/2]){
     const radius=u=>.5*(u.length*Math.abs(Math.cos(u.pose.yaw-t))+u.width*Math.abs(Math.sin(u.pose.yaw-t)));
     if(Math.abs(dx*Math.sin(t)+dz*Math.cos(t))>=radius(a)+radius(b)-1e-6)return false;
   }
   return true;
 };
 function step(draw){
   tick++;
   if(draw)cf.step(1);else s.step(1,false);
   check(!s.agents.some(a=>!cars.some(c=>c.a===a)),'extra agents');
   for(const {a,z,g,m} of cars){
     if(!s.agents.includes(a)){
       firstExit[a.id]??=tick/10;
       continue;
     }
     const color=s.movementState(g,m.id);
     if(color==='green')firstGreen[a.id]??=tick/10;
     if(firstEntry[a.id]==null&&a.progress+a.length/2>z.stop+1e-7){
       check(color==='green','non-green entry '+a.id);
       firstEntry[a.id]=tick/10;
     }
     elapsedStop[a.id]=Math.max(elapsedStop[a.id]||0,+(a.queueSeconds||0).toFixed(2));
   }
   for(const a of s.agents)for(const b of s.agents)if(a.id<b.id)check(!intersects(a,b),'overlap '+[a.id,b.id,tick]);
   if(s.agents.includes(lead)&&s.agents.includes(rear)&&lead.blockerId===rear.id&&rear.blockerId===lead.id){
     mutual++;
     if(opposing&&s.agents.includes(opposing)&&opposing.blockerId===lead.id)chain++;
   }
   const lamps=j.signalGroups.map(g=>s.mainSignal(g));
   check(lamps[0]===lamps[2]&&lamps[1]===lamps[3]&&!(lamps[0]==='green'&&lamps[1]==='green'),'conflicting lamps');
 }
 const initial=status();
 if(kind==='chain'){
   while(tick<19)step(false);
 }else{
   while(firstGreen[lead.id]==null&&tick<400)step(false);
   check(firstGreen[lead.id]!=null,'no initial green');
 }
 step(true);
 window.queueProbe={cars,step,finish(){
   while(tick<5000&&s.agents.length)step(false);
   return {seconds:tick/10,firstGreen,firstEntry,firstExit,elapsedStop,mutualSec:mutual/10,chainSec:chain/10,
           done:s.stats().done,incidents:s.stats().incidents,remaining:status().filter(x=>s.agents.some(a=>a.id===x.id))};
 }};
 return {kind,controller:s.signalMode,gapM:+measured.toFixed(4),initial,inspectedSec:tick/10,inspected:status()};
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

    def case(kind,mode):
        drawer(True)
        expand('#pj-sim-section')
        for _ in range(4):
            if page.evaluate("PBFCruxFlow.pedestrianMode==='none'"):
                break
            click('#pj-ped-mode')
        expand('#pj-control-section')
        for _ in range(7):
            if page.evaluate("m=>testSim.signalMode===m",mode):
                break
            click('#pj-control-mode')
        drawer(False)
        click('#pj-quick-reset')
        page.evaluate('drawLog.length=0')
        run=page.evaluate(PROBE,dict(kind=kind,mode=mode,gap=.10))
        print(width,'probe',run,flush=True)
        page.wait_for_function("drawLog.some(v=>typeof v==='string'&&v.includes('SG3'))")
        subject=2 if kind=="chain" else 0
        xy=page.evaluate("""i=>{
          const r=document.querySelector('#pj-canvas').getBoundingClientRect();
          const point=liveProjection.project(queueProbe.cars[i].a.pose);
          return [point.x+r.left,point.y+r.top];
        }""",subject)
        assert 0<xy[0]<width and 0<xy[1]<height,xy
        (page.touchscreen.tap if touch else page.mouse.click)(*xy)
        leader=run['initial'][subject]
        page.wait_for_function('id=>document.querySelector("#pj-agent-info").innerText.trim().startsWith("#"+id+" · ")',
                               arg=leader['id'],timeout=7000)
        msg=page.locator('#pj-agent-info').inner_text()
        print(width,'observed',repr(msg),flush=True)
        assert '汽車' in msg and leader['group'] in msg,msg
        if kind=='chain':
            assert '綠燈' in msg and '#10 → #4 → #8' in msg and '自行車' in msg,msg
            assert '目前互等' not in msg,msg
        else:
            assert '綠燈' in msg,msg
        assert page.locator('#pj-agent-info').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        run['observed']=msg
        drawer(False)
        clear=page.evaluate('queueProbe.finish()')
        run['clearance']=clear
        print(width,'cleared',clear,flush=True)
        assert not clear['incidents'],clear
        if legacy:
            assert clear['mutualSec']>0 and clear['done']==0
            assert '入口匯入受阻' in msg and ('#9' if kind=='left' else '#4') in msg,msg
            if kind=='through':
                assert clear['chainSec']>0
        else:
            assert not clear['mutualSec'] and not clear['chainSec']
            assert clear['done']==len(run['initial']) and clear['seconds']<=120
            assert '入口匯入受阻' not in msg
            times=clear['firstEntry']
            lead=str(run['initial'][0]['id'])
            assert times[lead]-clear['firstGreen'][lead]<=10
            assert times[lead]<times['9' if kind=='left' else '4']
            if kind=='through':
                assert times[lead]<times['6']
            if kind=='chain':
                assert times['6']<times[lead]<times['4']<times['10']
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
    assert result['version']==('0.935.2' if legacy else '0.935.3')
    result['renderer']=page.evaluate('PBFCruxFlow.renderer.state')
    assert page.evaluate("PBFCruxFlow.snapshot.trafficMode==='permissive' && PBFCruxFlow.snapshot.lanes.length===8")
    for kind,mode in [('left','maxpressure'),('through','mpc')]:
        case(kind,mode)
    if not legacy:
        case('chain','maxpressure')
    click('#pj-quick-reset')
    assert page.evaluate('testSim.agents.length===0&&testSim.stats().elapsed===0')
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
    """Train 0.935.2, change code served to the same context and test selection."""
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
    build('0.935.2')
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
    build('0.935.3')
    states.append(state())
    for key in ['traffic-rule','road-width','road-width','traffic-rule']:
        expand('#pj-sim-section')
        p.click('#pj-'+key)
        states.append(state())
    ctx.close()
    assert not errors,errors
    assert len({s['fingerprint'] for s in states})==1
    assert [s['rule'] for s in states]==['permissive','permissive','directional','directional','directional','permissive']
    assert states[3]['lanes']>states[2]['lanes']
    assert [s['modes'] for s in states]==[['dqn','fixed'] if i in (0,1,5) else ['fixed','fixed'] for i in range(6)]
    return dict(states=states,errors=errors,training=ai['TRAINING'])


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--upgrade-from',type=Path, help='also test IndexedDB against v0.935.2')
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
