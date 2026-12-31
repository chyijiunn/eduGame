"""Offline browser check for a 32 degree bend, displayed lamp colors, movement permissions
and an offset same-turn queue. Run from the candidate root in Python Playwright.
Set CHROMIUM_PATH and JSCAD_BUNDLE to local files. No network, map or real traffic data needed.

python -B tests/browser-09354.py --legacy --root ../v12 --output baseline.json
python -B tests/browser-09354.py --changed-from ../v12 --output canvas.json
python -B tests/browser-09354.py --webgl --output webgl.json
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

ANGLES = [270, 180, 90, 328]  # west, south, east, northwest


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
    a, b = math.radians(ANGLES[-1]), math.radians(ANGLES[-1]+14)
    near = next(e for e in city["elements"] if e["id"] == 5)
    x,z = 11.5*math.sin(a), 11.5*math.cos(a)
    near.update(lat=23+z/111195,lon=120+x/(111320*.9205))
    far = dict(type="node",id=6,tags={},lat=23+(z+300*math.cos(b))/111195,
               lon=120+(x+300*math.sin(b))/(111320*.9205))
    city["elements"].extend([far,dict(type="way",id=106,nodes=[5,6],tags=dict(
        highway="residential",width="8",sidewalk="no",lanes="2",name="Road 1"))])
    return city


# Observe badge paint calls without changing the visual output or timing.
OBSERVE_MAP = r"""()=>{
 const P=PBFJunctionCore.projection;
 PBFJunctionCore.projection=(...args)=>(window.liveProjection=P(...args));
 const c=document.getElementById('pj-canvas').getContext('2d');
 const arc=c.arc,fillText=c.fillText;
 window.drawLog=[];
 window.lampLog=[];const actual=c.fill;c.fill=function(...args){if(['#ffb000','#834812'].includes(this.fillStyle))lampLog.push(this.fillStyle);return actual.apply(this,args)};
 let color='';
 c.arc=function(x,y,r,...args){
    if(r===4)color=this.fillStyle;
    return arc.call(this,x,y,r,...args);
 };
 c.fillText=function(t,...args){
    if(/^SG\d/.test(t))drawLog.push({t,color});
    else if(drawLog.length&&/^(↔|直行|左轉|右轉)/.test(t))drawLog.at(-1).legend=t;
    return fillText.call(this,t,...args);
 };
}"""


# The UI's simulator advances at 0.1 s per tick. Inspect movement states on
# every tick and render the first occurrence of each distinct state pattern.
PAIR = """({legacy,mode})=>{
 const sim=testSim,cf=PBFCruxFlow,j=cf.snapshot,groups=j.signalGroups;
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 check(!cf.running&&sim.stats().elapsed===0&&sim.signalMode===mode&&cf.pedestrianMode==='none'
       &&document.querySelector('#pj-seed').value==='417','controller/mode/reset/seed');
 check(j.trafficMode==='permissive'&&groups.length===4,'wrong road mode');
 for(const e of j.entryPoints)e.profiles={'weekday:vehicle':Array(97).fill(0),'weekday:bicycle':Array(97).fill(0)};
 const links=groups.map(g=>sim.linkedSignals(g));
 const movements=groups.map(g=>g.movementIds.map(id=>j.movements.find(m=>m.id===id)).filter(m=>m.enabled!==false));
 const turns=movements.map(ms=>ms.map(m=>m.turn));
 const out={links,turns,mode,checked:0,mismatch13:0,mismatch24:0,crossGreen:0,wrongAspect:0,
   colors:groups.map(()=>({red:0,yellow:0,green:0})),transitions:[]};
 const seen=new Set;
 let previous='';
 window.nextAspect=()=>{
   while(out.checked<1200){
     sim.step(1,false);
     ++out.checked;
     const lights=groups.map(g=>sim.mainSignal(g));
     const [a,b,c,d]=lights;
     if(a!==c)++out.mismatch13;
     if(b!==d)++out.mismatch24;
     if([a,c].includes('green')&&[b,d].includes('green'))++out.crossGreen;
     for(const [i,g] of groups.entries()){
       ++out.colors[i][lights[i]];
       for(const m of movements[i])if(sim.movementState(g,m.id)!==lights[i])++out.wrongAspect;
     }
     const key=lights.join(',');
     if(key!==previous){out.transitions.push({at:out.checked/10,lights});previous=key}
     if(!seen.has(key)){
       seen.add(key);drawLog.length=0;
       cf.step(0);
       check(Math.abs(sim.stats().elapsed-out.checked/10)<1e-6,'model clock');
       return {at:out.checked/10,lights};
     }
   }
   return {out};
 };
 return {links,turns,groups:groups.map(g=>[g.id,g.name,g.faceYaw])};
}"""


def signals(page, legacy, mode):
    meta=page.evaluate(PAIR,dict(legacy=legacy,mode=mode))
    print('groups',meta,flush=True)
    panels=[]
    colors={'green':('綠燈','#22c55e','rgb(34, 197, 94)'),
            'yellow':('黃燈','#fbbf24','rgb(251, 191, 36)'),
            'red':('紅燈','#ef4444','rgb(239, 68, 68)')}
    while True:
        obs=page.evaluate('nextAspect()')
        if 'out' in obs:
            break
        page.wait_for_function('drawLog.length>=4',timeout=3500)
        frame=page.evaluate("""()=>({
           rows:Array.from(document.querySelectorAll('#pj-control-states .pj-phase-row')).map(el=>
             ({t:el.textContent,color:getComputedStyle(el.querySelector('span')).backgroundColor})),
           canvas:drawLog.slice(-4),
           status:document.querySelector('#pj-control-status').textContent
        })""")
        print('frame',obs,frame,flush=True)
        for i,state in enumerate(obs['lights']):
            sg='SG'+str(i+1)
            row=next(x for x in frame['rows'] if x['t'].startswith(sg+' '))
            dot=next(x for x in frame['canvas'] if x['t'].startswith(sg+' '))
            name,hexcode,rgb=colors[state]
            assert row['color']==rgb and name in row['t'] and dot['color']==hexcode,(row,dot,state)
            legend=dot.get('legend','')
            peer=meta['links'][i]
            if peer:
                assert legend.startswith('↔ '+peer[0]),legend
            else:
                assert '↔' not in legend,legend
            for turn in ['直行','左轉','右轉']:
                for label in [row['t'],legend]:
                    assert (turn in label)==(state!='red'),(turn,label,state)
        panels.append(dict(**obs,**frame))
    result=obs['out']
    print('summary',result,flush=True)
    assert all(min(row.values())>0 for row in result['colors'])
    assert result['checked']==1200 and not result['crossGreen'] and not result['wrongAspect']
    assert not result['mismatch13'] and (result['mismatch24']>0)==legacy
    assert all(sorted(turns)==['left','right','through'] for turns in result['turns'])
    assert result['links']==[['SG3'],[] if legacy else ['SG4'],['SG1'],[] if legacy else ['SG2']]
    result['panels']=panels
    return result


QUEUE="""legacy=>{
 const sim=testSim,cf=PBFCruxFlow,j=cf.snapshot,groups=j.signalGroups;
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 check(!cf.running&&sim.stats().elapsed===0&&sim.signalMode==='maxpressure'&&cf.pedestrianMode==='none','not reset');
 const g=groups.find(g=>g.id==='SG4');
 for(const e of j.entryPoints)e.profiles={'weekday:vehicle':Array(97).fill(0),'weekday:bicycle':Array(97).fill(0)};
 sim.setDetector(g.nodeId,{minGreen:50,maxGreen:60});
 const r=[...sim.routes.values()].flat().find(r=>r.zones.length&&g.movementIds.includes(r.zones[0].movementId)&&
        j.movements.find(m=>m.id===r.zones[0].movementId).turn==='left');
 const e=j.entryPoints.find(e=>sim.routes.get(e.id)?.includes(r));
 function queue(kind,start){
   const metric=kind==='bicycle'?'bicycle':'vehicle';
   if(metric==='vehicle')sim.setVehicleMix({car:+(kind==='car'),motorcycle:+(kind==='motorcycle'),bus:0,truck:+(kind==='truck')});
   e.od={...e.od,['weekday:'+metric]:Object.fromEntries(sim.routes.get(e.id).map(q=>[q.exitId,+(q.exitId===r.exitId)]))};
   check(sim.scheduleEvent({entryId:e.id,metric,count:1,start,duration:.1}),'event rejected');
 }
 // Independent separating-axis check of the displayed oriented bodies.
 function gap(a,b){
   let margin=-Infinity;
   const dx=a.pose.x-b.pose.x,dz=a.pose.z-b.pose.z;
   for(const v of [a,b])for(const t of [v.pose.yaw,v.pose.yaw+Math.PI/2]){
     const radius=u=>.5*(u.length*Math.abs(Math.cos(u.pose.yaw-t))+u.width*Math.abs(Math.sin(u.pose.yaw-t)));
     margin=Math.max(margin,Math.abs(dx*Math.sin(t)+dz*Math.cos(t))-radius(a)-radius(b));
   }
   return margin;
 }
 const kinds=['car','bicycle','motorcycle','bicycle','truck'],roster=[];
 let tick=0;
 const status=()=>sim.agents.map(a=>({id:a.id,type:a.type,speed:a.speed,length:a.length,width:a.width,
    lateral:a.lateral,reason:a.blockReason,blockedBy:a.blockerId,queue:a.queueSeconds,exit:a.route.exitId,
    gapToLead:a===roster[0]?null:gap(a,roster[0])}));
 const run={entry:e.id,exit:r.exitId,routeStop:r.zones[0].stop,firstGreen:null,firstEntry:{},firstExit:{},
   mismatch24:0,mismatch13:0,mutual:0,mutual13:0,overlaps:0,nonGreen:0,activeAtGreen:null};
 function step(){
   tick++;
   const i=(tick-1)/15;
   if(Number.isInteger(i)&&i<kinds.length)queue(kinds[i],tick/10);
   sim.step(1,false);
   for(const a of sim.agents)if(!roster.includes(a))roster.push(a);
   const [l1,l2,l3,l4]=groups.map(g=>sim.mainSignal(g));
   if(l1!==l3)++run.mismatch13;
   if(l2!==l4)++run.mismatch24;
   check(!([l1,l3].includes('green')&&[l2,l4].includes('green')),'cross-green');
   if(l4==='green'&&run.firstGreen==null){run.firstGreen=tick/10;run.activeAtGreen=status()}
   for(const a of roster){
     if(!sim.agents.includes(a)){
       run.firstExit[a.id]??=tick/10;
       continue;
     }
     const z=a.route.zones[0];
     check(z.movementId===r.zones[0].movementId,'wrong movement');
     if(a.progress+a.length/2>z.stop+1e-7&&run.firstEntry[a.id]==null){
        run.firstEntry[a.id]=tick/10;
        if(l4!=='green'||sim.movementState(g,z.movementId)!=='green')++run.nonGreen;
     }
     for(const b of sim.agents)if(a.id<b.id){
       if(gap(a,b)<-1e-6)++run.overlaps;
       if(a.blockerId===b.id&&b.blockerId===a.id){
          ++run.mutual;
          if(a===roster[0]&&b===roster[2])++run.mutual13;
       }
     }
   }
 }
 while(tick<900&&run.firstGreen==null)step();
 step();step();
 check(roster.length===5&&kinds.every((kind,i)=>roster[i].type===kind),'wrong queue '+JSON.stringify(status()));
 check(Math.abs(roster[0].length-4.136)<.005,'expected JSCAD dimensions '+roster[0].length);
 drawLog.length=0;
 cf.step(0);
 window.browserQueue={roster,finish(){
   while(tick<5000&&sim.agents.length)step();
   return {...run,seconds:tick/10,done:sim.stats().done,incidents:sim.stats().incidents,remaining:status()};
 }};
 return run;
}"""

def exercise(browser, root, width, height, legacy):
    touch = width <= 1024
    page = browser.new_page(viewport=dict(width=width, height=height), has_touch=touch,
                            is_mobile=touch, service_workers='block')
    page.set_default_timeout(int(os.getenv('CRUX_TEST_TIMEOUT', '80000')))
    page.route('**/*', lambda r: offline(root, r))
    page.route('**/libs/jscad/jscad-modeling.min.js', lambda route:
               route.fulfill(path=os.environ['JSCAD_BUNDLE'],content_type='application/javascript'))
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
        page.locator('#pj-drawer').evaluate('async e=>await Promise.all(e.getAnimations().map(a=>a.finished.catch(()=>{})))')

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
        page.wait_for_function('PBFCruxFlow.running && PBFJunctionModels.ready')
        drawer(False)
        click('#pj-quick-reset')

    def switch(mode):
        drawer(True)
        expand('#pj-sim-section')
        for _ in range(4):
            if page.evaluate("PBFCruxFlow.pedestrianMode==='none'"):
                break
            click('#pj-ped-mode')
        note=page.locator('#pj-rule-note')
        assert note.is_visible() and note.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        actual=note.inner_text()
        result.setdefault('pairNotes',[]).append(actual)
        assert ('同步換燈 SG1 ↔ SG3、SG2 ↔ SG4。' in actual)==(not legacy),actual
        expand('#pj-control-section')
        for _ in range(7):
            if page.evaluate("m=>testSim.signalMode===m",mode):
                break
            click('#pj-control-mode')
        drawer(False)
        click('#pj-quick-reset')
        page.evaluate('drawLog.length=0')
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
    assert result['version']==('0.935.3' if legacy else '0.935.5')
    result['renderer']=page.evaluate('PBFCruxFlow.renderer.state')
    assert page.evaluate("PBFCruxFlow.snapshot.trafficMode==='permissive' && PBFCruxFlow.snapshot.lanes.length===10")
    switch('fixed')
    result['pairs']=signals(page,legacy,'fixed')
    switch('maxpressure')
    observed=page.evaluate(QUEUE,legacy)
    print('green',observed,flush=True)
    page.wait_for_function('drawLog.length>=4')
    messages=[]
    if not legacy:
        assert page.evaluate("lampLog.includes('#ffb000') && document.body.textContent.includes('Huber Loss')")
        result['amber']=page.evaluate('lampLog.length')
    for index in (0,2):
        xy=page.evaluate("""i=>{
            const r=document.querySelector('#pj-canvas').getBoundingClientRect();
            const q=liveProjection.project(browserQueue.roster[i].pose);
            return [q.x+r.left,q.y+r.top];
        }""",index)
        assert 0<xy[0]<width and 0<xy[1]<height
        (page.touchscreen.tap if touch else page.mouse.click)(*xy)
        page.wait_for_function('id=>document.querySelector("#pj-agent-info").innerText.trim().startsWith("#"+id+" · ")',
                               arg=index+1,timeout=3500)
        msg=page.locator('#pj-agent-info').inner_text()
        print('observed',index,repr(msg),flush=True)
        assert ('機車' if index else '汽車') in msg and 'SG4 · 左轉 · 綠燈' in msg
        assert page.locator('#pj-agent-info').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        if legacy:
            assert ('個體碰撞' if index else '入口匯入受阻') in msg
            assert ('#3 → #1 → #3' if index else '#1 → #3 → #1') in msg
            assert ('同向右前方' if index else '同向左後方') in msg
            assert '對向連動' not in msg
        else:
            assert '目前互等' not in msg and '對向連動 SG4 ↔ SG2' in msg
        messages.append(msg)
        drawer(False)
    queue=page.evaluate('browserQueue.finish()')
    print('finish',queue,flush=True)
    result['queue']=dict(**queue,observed=messages)
    assert queue['firstGreen'] is not None and queue['firstGreen']>0
    assert not any(queue[k] for k in ('incidents','overlaps','nonGreen','mismatch13'))
    atgreen=queue['activeAtGreen']
    assert len(atgreen)==5 and atgreen[2]['lateral']<0 and atgreen[3]['lateral']>0
    if legacy:
        assert queue['mutual13']>=3700 and queue['mismatch24'] and queue['done']==0
        assert atgreen[0]['blockedBy']==3 and atgreen[2]['blockedBy']==1
        assert atgreen[2]['reason']=='個體碰撞'
    else:
        assert queue['mutual']==0 and queue['mismatch24']==0
        assert queue['done']==5 and not queue['remaining'] and queue['seconds']<=120
        assert 0<=queue['firstEntry']['1']-queue['firstGreen']<=10
        assert queue['firstEntry']['1']<queue['firstEntry']['3']
    click('#pj-quick-reset')
    assert page.evaluate('testSim.agents.length===0&&testSim.stats().elapsed===0')
    if not legacy:
        page.evaluate(QUEUE,False)
        page.evaluate("lampLog.length=0")
        click('#pj-quick-run')
        page.wait_for_function("lampLog.includes('#ffb000') && lampLog.includes('#834812')",timeout=10000)
        click('#pj-quick-run')
        result['flash']=page.evaluate('Array.from(new Set(lampLog))')
        click('#pj-quick-reset')
    drawer(True)
    click('#pj-back')
    page.wait_for_url(BASE+'index.html')
    page.wait_for_function('window.driveLab && !driveLab.scene.empty && !CruxTransfer.token()')
    assert page.evaluate('driveLab.scene.roads.length===5&&driveLab.scene.roads.every(r=>r.width===8)')
    page.close()
    assert not errors,errors
    result.update(errors=errors, returnedToOriginal=True)
    return result


def upgrade(browser, source, old):
    """Train on three phases and verify two-phase builds reject those actions."""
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
        p.evaluate(OBSERVE)
        if p.locator('#pj-drawer').evaluate('d=>d.inert'):
            p.click('#pj-settings')
        expand('#pj-scene-section')
        p.click('#pj-build')
        p.wait_for_function('PBFCruxFlow.running && PBFCruxFlow.simulation.signals.length === 1')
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
            phases:testSim.getPlan()[0].phases.map(x=>x.id),
            storage:document.querySelector('[data-ai-storage]').textContent,
            status:document.querySelector('[data-ai-status]').textContent};
        }""")
        s['fingerprint']=fingerprint()
        print('migration',s,flush=True)
        return s
    p.goto(BASE+'index.html')
    p.wait_for_function('!!window.driveLab')
    p.evaluate('data=>driveLab.load(data)',junction())
    p.wait_for_function('!driveLab.scene.empty')
    p.evaluate('driveLab.pause(true); car.x=car.z=0')
    p.click('#settings')
    p.click('details:has(#raceCycles) > summary')
    p.click('#pj-launch')
    p.wait_for_url(BASE+'cruxflow/index.html')
    build('0.935.3')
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
    # Re-open the older release to check that the saved checkpoint
    # still works and was not overwritten during the two-phase load.
    current=old
    p.reload()
    build('0.935.3')
    states.append(state())
    ctx.close()
    assert not errors,errors
    assert len({s['fingerprint'] for s in states})==1
    assert [s['rule'] for s in states]==['permissive']*3
    assert [len(s['phases']) for s in states]==[3,2,3]
    assert [s['modes'] for s in states]==[['dqn'],['fixed'],['dqn']]
    return dict(states=states,errors=errors,training=ai['TRAINING'])


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--changed-from',type=Path)
    ap.add_argument('--legacy',action='store_true')
    ap.add_argument('--webgl',action='store_true')
    ap.add_argument('--root',type=Path,default=Path(__file__).resolve().parent.parent)
    ap.add_argument('--output',type=Path)
    ap.add_argument('--width',type=int,action='append',choices=[w for w,h in SIZES])
    args=ap.parse_args()
    source=args.root.resolve()
    files=['bridge.js','core.js','simulation.js','version.js','models.js','dqn-ui.js','dqn.js','dqn-worker.js']
    def hashes():
        return {f:sha256((source/'junction'/f).read_bytes()).hexdigest() for f in files}
    with sync_playwright() as p:
        options=['--use-angle=swiftshader','--enable-unsafe-swiftshader'] if args.webgl else ['--disable-webgl','--disable-gpu']
        browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=options)
        result=dict(chromium=browser.version,hashes=hashes(),seed=417,angles=ANGLES,
                    modeling=sha256(Path(os.environ['JSCAD_BUNDLE']).read_bytes()).hexdigest(),runs=[])
        if args.changed_from:
            result['migration']=upgrade(browser,source,args.changed_from.resolve())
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
