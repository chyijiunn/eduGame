"""Offline CruxFlow turn queues and live blocker diagnosis.

Use CHROMIUM_PATH=/path/to/chromium python -B tests/browser-moto-09351.py
The synthetic lane agents are inserted directly into the live simulation. No
movement, signal, rendering, or timer functions are replaced with fake values.
"""
from pathlib import Path
import argparse
import hashlib
import json
import math
import os

from playwright.sync_api import sync_playwright
from browser_09337 import BASE, OBSERVE, offline, fixture


def intersection():
    city = fixture(False)
    city['elements'] = [e for e in city['elements'] if e['id'] != 902]
    for e in city['elements']:
        if e['type'] == 'way':
            e['tags'].update(sidewalk='no', lanes='2')
        elif e['id'] != 1:
            t = math.radians((0, 68, 180, 248)[e['id']-2])
            e.update(lat=23 + 300 * math.cos(t) / 111195,
                     lon=120 + 300 * math.sin(t) / (111320 * .9205))
    return city


PREPARE = """scenario => {
 const cf=PBFCruxFlow, j=cf.snapshot, s=testSim, S=PBFJunctionSimulation;
 const check=(v,msg)=>{if(!v)throw Error(msg)};
 const action=id=>document.getElementById('pj-'+id).click();
 check(!cf.running && cf.pedestrianMode==='none','must be paused in vehicle-only mode');
 check(document.getElementById('pj-seed').value==='417','seed');
 for(const e of j.entryPoints){
   e.profiles={'weekday:vehicle':Array(97).fill(0),'weekday:bicycle':Array(97).fill(0)};
 }
 if(s.signalMode!=='manual')action('control-mode');
 check(s.signalMode==='manual','mode');
 for(let i=0;i<5 && cf.selectedSignal!=='SG4';i++)action('control-group');
 check(cf.selectedSignal==='SG4','group');
 const group=j.signalGroups.find(q=>q.id==='SG4');
 const right=j.movements.find(m=>m.turn==='right'&&group.movementIds.includes(m.id));
 const phase=s.getPlan().find(n=>n.nodeId===group.nodeId)?.phases.find(p=>p.movementIds?.includes(right.id));
 check(phase&&s.requestSignal(group.nodeId,phase.id),'missing turning phase '+JSON.stringify(s.getPlan()[0]));
 
 cf.step(110);
 check(!s.agents.length,'unexpected arrivals');
 const g=j.signalGroups.find(q=>q.id==='SG4');
 const turnOf=r=>j.movements.find(m=>m.id===r.zones[0].movementId)?.turn;
 const item=Array.from(s.routes.entries()).find(([id,rs])=>
    rs.some(r=>g.movementIds.includes(r.zones[0].movementId)));
 check(item,'missing SG4 entry');
 const [entryId,rs]=item;
 const run=scenario==='pair'?
   [[63,'through',0,0,'motorcycle'],[64,'right',.9,0,'motorcycle'],[65,'right',0,2.75,'bus']]:
   [[63,'left',0,0,'motorcycle'],[64,'right',.90,0,'motorcycle'],[65,'right',0,2.75,'bus']];
 for(const [id,turn,lateral,gap,type] of run){
   const route=rs.find(r=>turnOf(r)===turn && g.movementIds.includes(r.zones[0].movementId));
   check(route,'missing '+turn);
   const [width,length,height,target]=S.sizes[type];
   const progress=route.zones[0].stop-length/2-.3-gap;
   const pose=S.pose(route.path,progress);
   pose.x+=lateral*Math.cos(pose.yaw);pose.z-=lateral*Math.sin(pose.yaw);
   s.agents.push({id,route,width,length,height,target,type,metric:'vehicle',pose,
      progress,speed:0,lateral,wait:0,entryId});
 }
 window.sampleMoto=()=>s.agents.map(a=>{
   const z=a.route.zones[0];
   return {id:a.id,type:a.type,turn:turnOf(a.route),lamp:s.movementState(g,z.movementId),
      beforeLine:+(z.stop-a.progress-a.length/2).toFixed(3),speed:+a.speed.toFixed(3),
      reason:a.blockReason,section:a.blockSection,by:a.blockerId,seconds:a.reasonSeconds,queue:a.queueSeconds,wait:a.wait};
 });
 const before=sampleMoto();
 check(before[0].lamp===(scenario==='pair'?'red':'green') && before[1].lamp==='green','expect through red, right green '+JSON.stringify(before));
 cf.step(5);
 return {scenario,entryId,phase:phase.id,before,afterHalfSecond:sampleMoto()};
}"""

def exercise(browser, root, w, h):
    touch = w < 800
    page = browser.new_page(viewport=dict(width=w,height=h),has_touch=touch,
                            is_mobile=touch,service_workers='block')
    page.set_default_timeout(int(os.getenv('CRUX_TEST_TIMEOUT', '90000')))
    page.route('**/*', lambda r: offline(root,r))
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))

    def click(selector):
        element = page.locator(selector)
        element.tap() if touch else element.click()

    page.goto(BASE+'index.html')
    page.wait_for_function('!!window.driveLab')
    page.evaluate('data => driveLab.load(data)', intersection())
    page.wait_for_function('!driveLab.scene.empty')
    page.evaluate('driveLab.pause(true); car.x=car.z=0')
    click('#settings')
    click('details:has(#raceCycles) > summary')
    click('#pj-launch')
    page.wait_for_url(BASE+'cruxflow/index.html')
    page.wait_for_function('!!window.PBFCruxFlow && !document.querySelector("#pj").hidden')
    # This test explicitly needs the v0.935.1 turn-only signal.
    page.evaluate('''() => { const btn=document.querySelector('#pj-traffic-rule');if(btn.dataset.rule==='permissive')btn.click(); }''')
    assert page.locator('#pj-traffic-rule').get_attribute('data-rule')=='directional'
    click('#pj-build')
    page.wait_for_function('PBFCruxFlow.running')
    page.keyboard.press('Escape')
    page.evaluate(OBSERVE)
    # Capture the unmodified live projection; synthetic probes do not assume
    # a fixed pixel offset for actors in different viewport sizes.
    page.evaluate("""()=>{
       const C=PBFJunctionCore,P=C.projection;
       C.projection=(...args)=>(window.motoProjection=P(...args));
       for(let i=0;i<3&&PBFCruxFlow.pedestrianMode!=='none';i++)document.getElementById('pj-ped-mode').click();
       const canvas=document.getElementById('pj-canvas'), r=canvas.getBoundingClientRect();
       canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:innerWidth<800?-630:-1100,clientX:r.left+r.width/2,clientY:r.top+r.height/2}));
    }""")
    result = dict(size=[w,h],touch=touch,version=page.evaluate('PBFCruxVersion.version'),
                  renderer=page.evaluate('PBFCruxFlow.renderer.state'),scenarios=[])
    assert result['version']=='0.935.2'
    for scenario in ['pair','turns']:
        click('#pj-quick-reset')
        state = page.evaluate(PREPARE,scenario)
        result['scenarios'].append(state)
        print(w,scenario,state['afterHalfSecond'],flush=True)
        stopped = [a for a in state['afterHalfSecond'] if a['id']==64 and a.get('by')==63 and a['speed']<.2]
        if not stopped:
            stopped=[a for a in state['afterHalfSecond'] if a.get('by') and a['speed']<.2]
        assert stopped, state
        if stopped:
            v=stopped[0]
            xy=page.evaluate("""id=>{
               const a=testSim.agents.find(q=>q.id===id), r=document.getElementById('pj-canvas').getBoundingClientRect();
               const p=motoProjection.project(a.pose);
               return {x:p.x+r.left, y:p.y+r.top};
            }""",v['id'])
            assert 0<xy['x']<w and 0<xy['y']<h,xy
            (page.touchscreen.tap if touch else page.mouse.click)(xy['x'],xy['y'])
            page.wait_for_function('document.querySelector("#pj-agent-section").open',timeout=9000)
            # The drawer can open a frame before the selected vehicle is painted.
            page.wait_for_function('id=>document.querySelector("#pj-agent-info").innerText.trim().startsWith("#"+id+" · ")',
                                   arg=v['id'],timeout=9000)
            msg=page.locator('#pj-agent-info').inner_text()
            state['observed']=msg
            print(w,scenario,repr(msg),flush=True)
            assert f"#{v['id']} · " in msg and f"阻擋 #{v['by']}" in msg,msg
            assert v['seconds']>0 and v['queue']>=v['seconds']
            assert f"{v['seconds']:.1f} 秒 · 阻擋 #{v['by']}" in msg, msg
            assert f"阻擋來源 #{v['by']} · 機車 · 同向" in msg, msg
            assert f"本次連續停等 {v['queue']:.1f} 秒" in msg, msg
            assert f"累計等待 {v['wait']:.1f} 秒" in msg, msg
            assert page.locator('#pj-agent-info').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
            if scenario=='turns':
                assert (v['id'],v['by'])==(64,63),msg
            page.keyboard.press('Escape')
        page.evaluate('PBFCruxFlow.step(305)')
        state['after31s']=page.evaluate('sampleMoto()')
        print(w,scenario,state['after31s'],flush=True)
        assert not any(a['id']==64 for a in state['after31s']), state
        if scenario=='pair':
            assert any(a['id']==63 and a['lamp']=='red' and a['beforeLine']>=0 for a in state['after31s'])
        else:
            assert not state['after31s'],state
    page.close()
    assert not errors,errors
    result['errors']=errors
    return result


def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--output',type=Path)
    ap.add_argument('--width',type=int,choices=[1366,390])
    ap.add_argument('--root',type=Path,default=Path(__file__).resolve().parent.parent)
    args=ap.parse_args()
    source=args.root.resolve()
    hashes={f:hashlib.sha256((source/'junction'/f).read_bytes()).hexdigest()
            for f in ['bridge.js','simulation.js','version.js']}
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),headless=True,
                                  args=['--disable-webgl','--disable-gpu'])
        result=dict(chromium=browser.version,hashes=hashes,seed=417,angles=[0,68,180,248],
                    runs=[exercise(browser,source,w,h) for w,h in [(1366,768),(390,844)]
                          if not args.width or w==args.width])
        browser.close()
    if args.output:
        args.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print("PASS", result['chromium'], [r['size'] for r in result['runs']],flush=True)

if __name__=='__main__':
    main()
