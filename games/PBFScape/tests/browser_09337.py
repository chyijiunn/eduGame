"""Offline PBFScape ↔ CruxFlow integration in Chromium, with actual IndexedDB handoff.

Run with Python 3.10+, playwright and Chromium, e.g.
    CHROMIUM_PATH=/usr/bin/chromium python tests/browser_09337.py
For a comparison with the unmodified release, supply --baseline /path/to/0.933.5.
Four viewports test a mixed demand crossing. A second, four-entrance map
also tests converging sidewalk queues under two distinct demands.
Stop counts use person-ticks (0.1 model seconds each). The painted band and
the roadway overlap and must not be added. Separate fields count distinct people.
Synthetic geometry only. Touch emulation and software WebGL are not device tests.
"""
from argparse import ArgumentParser
import json
import mimetypes
import os
from pathlib import Path

from playwright.sync_api import sync_playwright


BASE = 'https://test.invalid/eduGame/games/PBFScape/'
SIZES = [(1366, 768), (390, 844), (768, 1024), (1024, 768)]


def fixture(corner):
    def node(i, x, z, **tags):
        return dict(type='node', id=i, lat=23 + z / 111195,
                    lon=120 + x / (111320 * .9205), tags=tags)

    elements = [node(1, 0, 0, highway='traffic_signals')]
    for i, (x, z) in enumerate([(0, 300), (300, 0), (0, -300), (-300, 0)], 2):
        elements.extend([node(i, x, z), dict(
            type='way', id=100 + i, nodes=[1, i],
            tags=dict(highway='residential', width='8', sidewalk='separate' if corner else 'both',
                      name=f'Road {i % 2}'))])
    elements.append(node(902, 0, 15, highway='crossing', crossing='marked'))
    if corner:
        # Two paths bend around each corner. The same marked crossing joins them.
        # The app imports the footways and creates the connectors itself.
        for i, sign in enumerate((-1, 1)):
            k = 1000 + i * 10
            elements.extend([node(k, sign * 4.8, 9), node(k + 1, sign * 4.8, 100),
                             node(k + 2, sign * 100, 9)])
            for d in (1, 2):
                elements.append(dict(type='way', id=5000 + k + d, nodes=[k, k + d],
                                     tags=dict(highway='footway', footway='sidewalk', width='1.6')))
    return dict(elements=elements, simDrivePackage=dict(name='Synthetic four-way crossing'))


def offline(root, route):
    url = route.request.url.split('?')[0]
    if url.startswith(BASE):
        path = (root / url[len(BASE):]).resolve()
        if path.is_relative_to(root) and path.is_file():
            return route.fulfill(path=str(path), content_type=mimetypes.guess_type(path)[0]
                                 or 'application/octet-stream')
    if url.endswith('/eduGame/ga4.js'):
        return route.fulfill(body='', content_type='application/javascript')
    # No CDN, external maps, telemetry, Rapier or JSCAD downloads.
    route.fulfill(status=404, body='not in offline fixture')


# Observe the actual instance created by the UI's reset button. No signal, routing,
# physics or collision functions are substituted. Each run starts at time zero.
OBSERVE = """() => {
    const api = PBFJunctionSimulation, create = api.create;
    api.create = (...args) => (window.testSim = create(...args));
}"""


TRIAL = """scenario => {
    const mixed = scenario === 'mixed', burst = scenario === 'burst';
    const corner = scenario === 'corner' || burst, populated = mixed || corner;
    const perEntry = scenario === 'corner' ? 4 : 6;
    const seconds = corner ? 360 : mixed ? 240 : 120;
    const dt = PBFJunctionSimulation.DT;
    const sim = window.testSim, j = PBFCruxFlow.snapshot;
    const assert = (ok, msg) => { if (!ok) throw Error(msg) };
    assert(sim.stats().elapsed === 0 && !PBFCruxFlow.running, 'reset did not pause at 0');
    assert(dt === .1 && sim.signalMode === 'fixed' && sim.stats().walkableEntries === (corner ? 4 : 2), 'unexpected defaults');
    const crossings = j.pedestrianLinks.filter(l => l.isCrossing);
    assert(crossings.length === 1, 'expected a single imported crossing');
    const cw = crossings[0];
    const minX = Math.min(cw.a.x,cw.b.x), maxX = Math.max(cw.a.x,cw.b.x);
    assert(Math.abs(maxX-minX-8)<.01 && Math.abs(cw.a.z-15)<.01, 'wrong crossing geometry');
    const marking = j.crosswalks.find(q => q.id === cw.crossingId);
    assert(marking?.tags.crossing === 'marked' && marking.connected &&
           marking.markingWidth === 2.5 && Math.abs(minX+4)<.01 && Math.abs(cw.a.z-cw.b.z)<.01,
           'expected a connected 8 m by 2.5 m horizontal zebra crossing');
    // Check the whole marked band (including gaps between stripes) independently
    // of route or signal state. Four separating axes test a rotated body against
    // the axis-aligned marking. Both roads extend across this synthetic map.
    const halfX = (maxX-minX)/2, halfZ = marking.markingWidth/2;
    function location(a) {
        const {x,z,yaw} = a.pose, u = Math.sin(yaw), v = Math.cos(yaw);
        const l = a.length/2, w = a.width/2;
        const rx = Math.abs(u)*l + Math.abs(v)*w, rz = Math.abs(v)*l + Math.abs(u)*w;
        const dx = x - (maxX+minX)/2, dz = z - cw.a.z;
        const center = Math.abs(dx)<halfX && Math.abs(dz)<=halfZ;
        const painted = Math.abs(dx)<halfX+rx && Math.abs(dz)<halfZ+rz &&
            Math.abs(dx*u+dz*v)<l+halfX*Math.abs(u)+halfZ*Math.abs(v) &&
            Math.abs(dx*v-dz*u)<w+halfX*Math.abs(v)+halfZ*Math.abs(u);
        // The road mask has a 2 cm inset. Track the nominal marking separately.
        const road = Math.abs(x)<3.98+rx || Math.abs(z)<3.98+rz;
        return {center,painted,road,rx};
    }
    // Count distinct pairs whose planar body rectangles overlap in this level fixture.
    function overlaps(a,b) {
        const dx=b.pose.x-a.pose.x, dz=b.pose.z-a.pose.z;
        if (Math.hypot(dx,dz) >= (Math.hypot(a.width,a.length)+Math.hypot(b.width,b.length))/2)
            return false;
        const extent=(p,theta)=>(Math.abs(Math.cos(p.pose.yaw-theta))*p.length+
                                  Math.abs(Math.sin(p.pose.yaw-theta))*p.width)/2;
        for (const p of [a,b]) for (const theta of [p.pose.yaw,p.pose.yaw+Math.PI/2]) {
            if (Math.abs(Math.sin(theta)*dx+Math.cos(theta)*dz) >=
                extent(a,theta)+extent(b,theta)-.00001) return false;
        }
        return true;
    }
    function demand(entryId, metric, start, duration, count) {
        assert(sim.scheduleEvent({entryId,metric,start,duration,count}), 'event rejected');
    }
    for (const e of j.pedestrianEntries) {
        e.profiles = {'weekday:pedestrian':Array(97).fill(0)};
        if (populated && sim.pedestrianRoutes.get(e.id)?.length)
            demand(e.id,'pedestrian',0,burst || mixed ? 10 : 45,perEntry);
    }
    for (const e of j.entryPoints) {
        e.profiles = {'weekday:vehicle':Array(97).fill(0), 'weekday:bicycle':Array(97).fill(0)};
        // One vehicle from each arm, routed to the far end of the same axis.
        e.od = {'weekday:vehicle':Object.fromEntries(j.exitPoints.map(
            d => [d.id,Number(e.x*d.x+e.z*d.z < -.95*Math.hypot(e.x,e.z)*Math.hypot(d.x,d.z))]))};
        if (mixed) demand(e.id,'vehicle',46,1,1);
    }
    // Derive opposites from inbound lane headings, independently of phase IDs or group order.
    const approaches = j.movements.filter(m=>m.turn==='through').map(m=>({
        group:j.signalGroups.find(g=>g.movementIds.includes(m.id)), id:m.id,
        yaw:j.lanes.find(l=>l.id===m.fromLane).yaw
    }));
    const pairs = approaches.flatMap((a,i)=>approaches.slice(i+1)
        .filter(b=>Math.cos(a.yaw-b.yaw)<-.999).map(b=>[a,b]));
    assert(approaches.length===4 && pairs.length===2, 'missing opposite pair');
    const color = a => sim.movementState(a.group,a.id);
    const routesSeen = new Set();
    const occupied = new Set(), passed = new Set(), onRed = new Set(), previous = new Map();
    const touched = new Set(), greenTicks = [0,0], yellowTicks = [0,0];
    let asymmetric = 0, conflict = 0, stopped = 0, backwards = 0, redStarts = 0;
    const roadStopped = new Set(), paintedStopped = new Set(), direction = [0,0];
    const peoplePairs = new Set(), vehiclePairs = new Set();
    let roadStops=0, paintedStops=0, sidewalkStops=0, firstStop=null, at180=null;
    let longestRoadTicks=0, longestPaintedTicks=0;
    const measures = () => ({stopped,paintedStops,roadStops,sidewalkStops,
        paintedStopped:paintedStopped.size,roadStopped:roadStopped.size,
        longestRoadTicks,longestPaintedTicks,ppOverlaps:peoplePairs.size,pvOverlaps:vehiclePairs.size,
        entered:occupied.size,crossed:passed.size,pedestrians:sim.evaluation().pedestrian.completed});
    for (let t=0; t<Math.round(seconds/dt); t++) {
        sim.step(1,false);
        let active = 0;
        for (const [i,[a,b]] of pairs.entries()) {
            const first=color(a), second=color(b);
            if (first!==second) asymmetric++;
            if (sim.mainSignal) {
                assert(sim.mainSignal(a.group)===first && sim.mainSignal(b.group)===second,
                       'main lamp disagrees with through movement');
            }
            if (first==='green' && second==='green') greenTicks[i]++;
            if (first==='yellow' && second==='yellow') yellowTicks[i]++;
            if (first==='green' || second==='green') active++;
        }
        if (active>1) conflict++;
        for (const a of sim.agents) {
            if (a.metric==='vehicle') {
                if (!routesSeen.has(a.entryId)) {
                    const id=a.route.zones[0]?.movementId;
                    assert(approaches.some(m=>m.id===id), 'fixture vehicle turned instead of driving across');
                    routesSeen.add(a.entryId);
                }
                continue;
            }
            if (a.metric!=='pedestrian') continue;
            const {x,z}=a.pose, dir=Math.sign(a.route.path.points.at(-1).x);
            const {center,painted,road,rx}=location(a);
            assert(Number.isFinite(x+z+rx+a.speed) && dir, 'invalid pedestrian pose');
            const red=sim.pedestrianSignal(cw)==='red';
            // First body contact tests entry. A later red during clearance is legal.
            if (painted && !touched.has(a.id)) {
                if (red) redStarts++;
                touched.add(a.id);
            }
            const prev = previous.get(a.id);
            const dx = prev ? (x-prev.x)*dir : Infinity;
            const slow = a.speed<.2 || (prev && Math.hypot(x-prev.x,z-prev.z)<.0001);
            const roadTicks = road && slow ? (prev?.roadTicks || 0)+1 : 0;
            const paintedTicks = painted && slow ? (prev?.paintedTicks || 0)+1 : 0;
            longestRoadTicks = Math.max(longestRoadTicks,roadTicks);
            longestPaintedTicks = Math.max(longestPaintedTicks,paintedTicks);
            if (center) {
                occupied.add(a.id);
                if (red) onRed.add(a.id);
                if (slow || Math.abs(dx)<.0001) stopped++;
                if (dx<-.0001) backwards++;
            }
            if (slow) {
                if (road) {roadStops++;roadStopped.add(a.id)}
                if (painted) {paintedStops++;paintedStopped.add(a.id)}
                if (!road && !painted) sidewalkStops++;
                else firstStop ??= {tick:t+1,id:a.id,type:a.type,x,z,center,painted,road,
                                    reason:a.blockReason,blocker:a.blockerId};
            }
            if (occupied.has(a.id) && !passed.has(a.id) && (dir>0 ? x-rx>maxX : x+rx<minX)) {
                passed.add(a.id);
                direction[dir>0 ? 0 : 1]++;
            }
            previous.set(a.id,{x,z,roadTicks,paintedTicks});
            for (const b of sim.agents) {
                const ped=b.metric==='pedestrian';
                if (ped && b.id<=a.id) continue;
                if (overlaps(a,b)) (ped?peoplePairs:vehiclePairs).add(a.id+'-'+b.id);
            }
        }
        if (corner && t+1===Math.round(180/dt)) at180=measures();
    }
    const ev=sim.evaluation();
    if(mixed) assert(routesSeen.size===4,'not all four entries tested');
    assert(Math.abs(PBFCruxFlow.simulation.elapsed-seconds)<.01, 'UI and simulation diverged');
    return {scenario,seconds,dt,greenTicks,yellowTicks,asymmetric,conflict,backwards,redStarts,
            onRed:onRed.size,firstStop,at180,...measures(),direction,incidents:ev.incidents,
            arrivals:ev.pedestrian.arrivals,vehicles:ev.vehicle.completed,
            unfinished:ev.unfinished,rejected:ev.rejected};
}"""


def exercise(browser, root, w, h, baseline, corner=False):
    touch = w <= 1024
    page = browser.new_page(viewport=dict(width=w, height=h), has_touch=touch,
                            is_mobile=touch, service_workers='block')
    page.set_default_timeout(int(os.environ.get('CRUX_TEST_TIMEOUT', '30000')))
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda d: (errors.append(d.message), d.dismiss()))
    page.route('**/*', lambda route: offline(root, route))

    def activate(selector):
        control = page.locator(selector)
        control.tap() if touch else control.click()

    page.goto(BASE + 'index.html')
    page.wait_for_function('!!window.driveLab')
    assert page.evaluate('PBFCruxVersion.version') == ('0.933.5' if baseline else '0.935.2')
    page.evaluate('data => driveLab.load(data)', fixture(corner))
    page.wait_for_function('!driveLab.scene.empty')
    page.evaluate('driveLab.pause(true); car.x=car.z=0')
    activate('#settings')
    activate('details:has(#raceCycles) > summary')
    activate('#pj-launch')
    page.wait_for_url(BASE + 'cruxflow/index.html')
    page.wait_for_function('!!window.PBFCruxFlow && !document.querySelector("#pj").hidden')
    assert page.evaluate('!!CruxTransfer.token() && cruxPayload.graph.nodes instanceof Map')
    assert page.evaluate('PBFCruxVersion.version') == ('0.933.5' if baseline else '0.935.2')
    # The historical benchmark checks the protected arrow sequence.
    if not baseline:
        page.evaluate('''() => { const btn=document.querySelector('#pj-traffic-rule');if(btn.dataset.rule==='permissive')btn.click(); }''')
        assert page.locator('#pj-traffic-rule').get_attribute('data-rule')=='directional'
    activate('#pj-build')
    page.wait_for_function('PBFCruxFlow.running && PBFCruxFlow.simulation.elapsed>0')
    assert page.evaluate('PBFCruxFlow.pedestrianMode') == 'crossing'
    renderer = page.evaluate('PBFCruxFlow.renderer')
    # Capture actual page timing in this software-rendered environment. No performance threshold.
    sample = page.evaluate('''async () => {
        const cf=PBFCruxFlow, t0=performance.now(), start=cf.simulation.elapsed, frames=cf.performance.frames;
        await new Promise(r=>setTimeout(r,1200));
        const seconds=(performance.now()-t0)/1000;
        return {seconds, fps:(cf.performance.frames-frames)/seconds,
            rate:(cf.simulation.elapsed-start)/seconds, lastPaintMs:cf.performance.render,
            active:cf.agents.length, speed:cf.speed, heapMiB:performance.memory?.usedJSHeapSize/1048576};
    }''')
    print('TIMING', w, h, 'corner' if corner else 'simple', json.dumps(sample), flush=True)
    assert renderer.get('frames', 0) > 0 or renderer['state'] == 'Canvas', renderer
    page.keyboard.press('Escape')
    assert page.evaluate('PBFCruxFlow.speed') == 2
    activate('#pj-quick-speed')
    assert page.evaluate('PBFCruxFlow.speed') == 5
    activate('#pj-quick-run')
    assert not page.evaluate('PBFCruxFlow.running')
    elapsed = page.evaluate('PBFCruxFlow.simulation.elapsed')
    page.wait_for_timeout(250)
    assert page.evaluate('PBFCruxFlow.simulation.elapsed') == elapsed
    activate('#pj-quick-run')
    page.wait_for_function('t => PBFCruxFlow.simulation.elapsed > t', arg=elapsed)
    assert page.locator('#pj-seed').input_value() == '417'
    page.evaluate(OBSERVE)
    results = []
    for scenario in (('corner', 'burst') if corner else ('signals', 'mixed')):
        activate('#pj-quick-reset')
        results.append(page.evaluate(TRIAL, scenario))
    print(f'{w}x{h} {renderer["state"]} Seed 417', json.dumps(results, ensure_ascii=False), flush=True)
    # Seek to a turn-only green using the public step API, then inspect the visible
    # controls to ensure no turn is displayed as a green main through head.
    activate('#pj-quick-reset')
    target = page.evaluate('''() => {
        for(let i=0;i<120;i++){
            const group=PBFCruxFlow.step(10).signals[0].groups
                .find(g=>g.main==='red' && g.state==='green');
            if(group) return group.id;
        }
    }''')
    assert target
    activate('#pj-settings')
    rows = page.locator('#pj-control-states .pj-phase-row')
    assert rows.count() == 4
    row = rows.filter(has_text=target + ' ·')
    assert '直行紅燈' in row.text_content() and '綠燈' in row.text_content()
    assert row.locator('.pj-phase-dot').evaluate('dot => dot.style.backgroundColor') == 'rgb(239, 68, 68)'
    activate('#pj-view-cycle')
    assert page.evaluate('PBFCruxFlow.mode') == '3D'
    activate('#pj-view-cycle')
    assert page.evaluate('PBFCruxFlow.mode') == '2D'
    activate('#pj-back')
    page.wait_for_url(BASE + 'index.html')
    page.wait_for_function('window.driveLab && !driveLab.scene.empty && !CruxTransfer.token()')
    assert page.evaluate('driveLab.scene.roads.length===4 && Math.hypot(car.x,car.z)<.01')
    page.close()
    assert not errors, errors
    for r in results:
        assert r['asymmetric'] == r['conflict'] == 0, r
        assert r['incidents'] == r['ppOverlaps'] == r['pvOverlaps'] == 0, r
        if r['scenario'] == 'signals':
            assert min(r['greenTicks']) > 0 and min(r['yellowTicks']) > 0, r
            continue
        count = {'mixed': 12, 'corner': 16, 'burst': 24}[r['scenario']]
        assert r['arrivals'] == count and r['sidewalkStops'] > 0, r
        if corner and baseline:
            assert r['paintedStops'] > 0 and r['roadStops'] > 0 and r['unfinished'] > 0, r
            if r['scenario'] == 'burst':
                assert r['stopped'] > 0, r
            else:
                assert r['stopped'] == 0 and r['firstStop']['type'] == 'wheelchair', r
            continue
        assert min(r['greenTicks']) > 0 and min(r['yellowTicks']) > 0, r
        assert r['stopped'] == r['roadStops'] == r['paintedStops'] == 0, r
        assert r['backwards'] == r['redStarts'] == 0, r
        assert r['entered'] == r['crossed'] == r['pedestrians'] == count, r
        assert r['direction'] == [count // 2, count // 2], r
        if not corner:
            assert r['onRed'] > 0 and r['vehicles'] == 4, r
        assert r['rejected'] == r['unfinished'] == 0, r
    label = 'baseline blockage reproduced' if baseline and corner else 'crossing checks'
    print('PASS', w, h, label, 'and IndexedDB round trip', flush=True)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--baseline', type=Path)
    parser.add_argument('--width', type=int, action='append', choices=[w for w,h in SIZES],
                        help='limit to selected widths, including the corner case at 1366')
    args = parser.parse_args()
    root = (args.baseline or Path(__file__).parent.parent).resolve()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),
                                    headless=True, args=['--use-angle=swiftshader',
                                                        '--enable-unsafe-swiftshader'])
        print('Chromium', browser.version, flush=True)
        for w, h in SIZES:
            if not args.width or w in args.width:
                exercise(browser, root, w, h, bool(args.baseline))
        if not args.width or SIZES[0][0] in args.width:
            exercise(browser, root, *SIZES[0], bool(args.baseline), corner=True)
        browser.close()
