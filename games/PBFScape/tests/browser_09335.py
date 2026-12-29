"""Offline PBFScape ↔ CruxFlow integration in Chromium, with actual IndexedDB handoff.

Run with Python 3.10+, playwright and Chromium, e.g.
    CHROMIUM_PATH=/usr/bin/chromium python tests/browser_09335.py
For a comparison with the unmodified release, supply --baseline /path/to/0.933.4.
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


def fixture():
    def node(i, x, z, **tags):
        return dict(type='node', id=i, lat=23 + z / 111195,
                    lon=120 + x / (111320 * .9205), tags=tags)

    elements = [node(1, 0, 0, highway='traffic_signals')]
    for i, (x, z) in enumerate([(0, 300), (300, 0), (0, -300), (-300, 0)], 2):
        elements.extend([node(i, x, z), dict(
            type='way', id=100 + i, nodes=[1, i],
            tags=dict(highway='residential', width='8', sidewalk='both', name=f'Road {i % 2}'))])
    elements.append(node(902, 0, 15, highway='crossing', crossing='marked'))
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


TRIAL = """mixed => {
    const sim = window.testSim, j = PBFCruxFlow.snapshot;
    const assert = (ok, msg) => { if (!ok) throw Error(msg) };
    assert(sim.stats().elapsed === 0 && !PBFCruxFlow.running, 'reset did not pause at 0');
    assert(sim.signalMode === 'fixed' && sim.stats().walkableEntries === 2, 'unexpected defaults');
    const crossings = j.pedestrianLinks.filter(l => l.isCrossing);
    assert(crossings.length === 1, 'expected a single imported crossing');
    const cw = crossings[0];
    const minX = Math.min(cw.a.x,cw.b.x), maxX = Math.max(cw.a.x,cw.b.x);
    assert(Math.abs(maxX-minX-8)<.01 && Math.abs(cw.a.z-15)<.01, 'wrong crossing geometry');
    function demand(entryId, metric, start, duration, count) {
        if (mixed) assert(sim.scheduleEvent({entryId,metric,start,duration,count}), 'event rejected');
    }
    for (const e of j.pedestrianEntries) {
        e.profiles = {'weekday:pedestrian':Array(97).fill(0)};
        if (sim.pedestrianRoutes.get(e.id)?.length) demand(e.id,'pedestrian',0,10,6);
    }
    for (const e of j.entryPoints) {
        e.profiles = {'weekday:vehicle':Array(97).fill(0), 'weekday:bicycle':Array(97).fill(0)};
        // One vehicle from each arm, routed to the far end of the same axis.
        e.od = {'weekday:vehicle':Object.fromEntries(j.exitPoints.map(
            d => [d.id,Number(e.x*d.x+e.z*d.z < -.95*Math.hypot(e.x,e.z)*Math.hypot(d.x,d.z))]))};
        demand(e.id,'vehicle',46,1,1);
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
    const seconds = mixed ? 240 : 120;
    for (let t=0; t<Math.round(seconds/PBFJunctionSimulation.DT); t++) {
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
            const {x,z}=a.pose, end=a.route.path.points.at(-1).x, dir=Math.sign(end);
            // The leading edge may already be in the crossing on green when the
            // body centre enters on red. Treat that as clearance, not a late start.
            const half=(Math.abs(Math.sin(a.pose.yaw))*a.length + Math.abs(Math.cos(a.pose.yaw))*a.width)/2;
            const inStrip=Math.abs(z-cw.a.z)<=cw.width/2;
            const red=sim.pedestrianSignal(cw)==='red';
            if (inStrip && x+half>minX && x-half<maxX && !touched.has(a.id)) {
                if (red) redStarts++;
                touched.add(a.id);
            }
            if (x>minX && x<maxX && inStrip) {
                occupied.add(a.id);
                if (red) onRed.add(a.id);
                const dx=(x-previous.get(a.id))*dir;
                if (a.speed<.2 || Math.abs(dx)<.0001) stopped++;
                if (dx<-.0001) backwards++;
            }
            if (occupied.has(a.id) && (dir>0 ? x>maxX : x<minX)) passed.add(a.id);
            previous.set(a.id,x);
        }
    }
    const ev=sim.evaluation();
    if(mixed) assert(routesSeen.size===4,'not all four entries tested');
    assert(Math.abs(PBFCruxFlow.simulation.elapsed-seconds)<.01, 'UI and simulation diverged');
    return {seconds,greenTicks,yellowTicks,asymmetric,conflict,stopped,backwards,redStarts,
            onRed:onRed.size,entered:occupied.size,crossed:passed.size,incidents:ev.incidents,
            pedestrians:ev.pedestrian.completed,vehicles:ev.vehicle.completed,
            unfinished:ev.unfinished,rejected:ev.rejected};
}"""


def exercise(browser, root, w, h, baseline):
    touch = w <= 1024
    page = browser.new_page(viewport=dict(width=w, height=h), has_touch=touch,
                            is_mobile=touch, service_workers='block')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda d: (errors.append(d.message), d.dismiss()))
    page.route('**/*', lambda route: offline(root, route))

    def activate(selector):
        control = page.locator(selector)
        control.tap() if touch else control.click()

    page.goto(BASE + 'index.html')
    page.wait_for_function('!!window.driveLab')
    assert page.evaluate('PBFCruxVersion.version') == ('0.933.4' if baseline else '0.933.5')
    page.evaluate('data => driveLab.load(data)', fixture())
    page.wait_for_function('!driveLab.scene.empty')
    page.evaluate('driveLab.pause(true); car.x=car.z=0')
    activate('#settings')
    activate('details:has(#raceCycles) > summary')
    activate('#pj-launch')
    page.wait_for_url(BASE + 'cruxflow/index.html')
    page.wait_for_function('!!window.PBFCruxFlow && !document.querySelector("#pj").hidden')
    assert page.evaluate('!!CruxTransfer.token() && cruxPayload.graph.nodes instanceof Map')
    assert page.evaluate('PBFCruxVersion.version') == ('0.933.4' if baseline else '0.933.5')
    activate('#pj-build')
    page.wait_for_function('PBFCruxFlow.running && PBFCruxFlow.simulation.elapsed>0')
    assert page.evaluate('PBFCruxFlow.pedestrianMode') == 'crossing'
    renderer = page.evaluate('PBFCruxFlow.renderer')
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
    page.evaluate(OBSERVE)
    results = []
    for mixed in (False, True):
        activate('#pj-quick-reset')
        results.append(page.evaluate(TRIAL, mixed))
    print(f'{w}x{h} {renderer["state"]}', json.dumps(results), flush=True)
    if not baseline:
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
    if not baseline:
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
        assert min(r['greenTicks']) > 0 and min(r['yellowTicks']) > 0 and r['conflict'] == 0, r
    signals, mixed = results
    if baseline:
        assert signals['asymmetric'] > 0 and mixed['stopped'] > 0 and mixed['unfinished'] > 0
    else:
        assert signals['asymmetric'] == mixed['asymmetric'] == 0
        assert mixed['stopped'] == mixed['backwards'] == mixed['redStarts'] == 0
        assert mixed['onRed'] > 0  # exercise an actual signal change while walking
        assert mixed['entered'] == mixed['crossed'] == mixed['pedestrians'] == 12
        assert mixed['vehicles'] == 4
        assert mixed['incidents'] == mixed['rejected'] == mixed['unfinished'] == 0
    print('PASS', w, h, 'baseline reproduced' if baseline else 'signal pairs, pedestrians and vehicles',
          'and IndexedDB round trip', flush=True)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--baseline', type=Path)
    args = parser.parse_args()
    root = (args.baseline or Path(__file__).parent.parent).resolve()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),
                                    headless=True, args=['--use-angle=swiftshader',
                                                        '--enable-unsafe-swiftshader'])
        print('Chromium', browser.version, flush=True)
        for w, h in SIZES:
            exercise(browser, root, w, h, bool(args.baseline))
        browser.close()
