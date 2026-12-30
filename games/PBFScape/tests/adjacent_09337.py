"""Offline CruxFlow marker and control regression on two synthetic intersections.

CHROMIUM_PATH=/usr/bin/chromium python tests/adjacent_09337.py
Use --root PATH to run against an extracted package. All requests are intercepted.
This checks UI selection on synthetic OSM-style JSON, not a binary PBF decoder,
field observations, hardware WebGL, a physical touchscreen or traffic safety.
"""
from argparse import ArgumentParser
from pathlib import Path
from math import hypot
import os
import sys

from playwright.sync_api import sync_playwright

sys.dont_write_bytecode = True


def adjacent():
    def node(i, x, z, **tags):
        return dict(type='node', id=i, lat=23 + z/111195,
                    lon=120 + x/(111320 * .9205), tags=tags)

    def road(i, a, b, name):
        return dict(type='way', id=i, nodes=[a, b], tags=dict(
            highway='residential', width='8', sidewalk='both', name=name))

    # Two four-way junctions 30 m apart, both in the default 50 m study radius.
    elements = [node(1, 0, 0, highway='traffic_signals'),
                node(2, 30, 0, highway='traffic_signals'),
                node(3, -300, 0), node(4, 300, 0),
                road(100, 3, 1, 'Main'), road(101, 1, 2, 'Main'),
                road(102, 2, 4, 'Main')]
    for i, x in [(1, 0), (2, 30)]:
        k = 10 * i
        elements.extend([node(k, x, 300), node(k+1, x, -300),
                         road(100+k, i, k, f'Cross {i}'),
                         road(101+k, i, k+1, f'Cross {i}'),
                         node(900+i, x, 15, highway='crossing', crossing='marked')])
    return dict(elements=elements, simDrivePackage=dict(name='Adjacent intersections'))


def exercise(browser, root, w, h):
    touch = w <= 1024
    page = browser.new_page(viewport=dict(width=w, height=h), has_touch=touch,
                            is_mobile=touch, service_workers='block')
    errors = []
    page.set_default_timeout(90000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda d: (errors.append(d.message), d.dismiss()))
    page.route('**/*', lambda route: offline(root, route))

    def activate(selector):
        control = page.locator(selector)
        control.tap() if touch else control.click()

    page.goto(BASE + 'index.html')
    page.wait_for_function('!!window.driveLab')
    version = page.evaluate('PBFCruxVersion.version')
    page.evaluate('data => driveLab.load(data)', adjacent())
    page.wait_for_function('!driveLab.scene.empty')
    page.evaluate('driveLab.pause(true); car.x=car.z=0')
    activate('#settings')
    activate('details:has(#raceCycles) > summary')
    activate('#pj-launch')
    page.wait_for_url(BASE + 'cruxflow/index.html')
    page.wait_for_function('!!window.PBFCruxFlow && !document.querySelector("#pj").hidden')
    assert page.evaluate('!!CruxTransfer.token() && cruxPayload.graph.nodes instanceof Map')
    assert page.evaluate('PBFCruxVersion.version') == version
    activate('#pj-build')
    page.wait_for_function('PBFCruxFlow.running && PBFCruxFlow.simulation.elapsed > 0')
    page.keyboard.press('Escape')
    activate('#pj-quick-run')
    assert not page.evaluate('PBFCruxFlow.running')
    elapsed = page.evaluate('PBFCruxFlow.simulation.elapsed')
    renderer = page.evaluate('PBFCruxFlow.renderer')
    print(f"{w}x{h} loaded {version} {renderer}", flush=True)
    assert renderer['state'] == 'Canvas' or renderer.get('frames', 0) > 0, renderer

    # Derive the expected (junction, signal) relation from the simulation, not the
    # projected hit regions. Candidate order links graph IDs to J01 and J02.
    nodes = page.locator('#pj-candidate option').evaluate_all('os => os.map(o => o.value)')
    assert len(nodes) == len(set(nodes)) == 2, nodes
    plans = page.evaluate("""PBFCruxFlow.simulation.signals.map(s =>
        [String(s.nodeId), s.groups.map(g => g.id)])""")
    groups = dict(plans)
    assert len(plans) == 2 and set(groups) == set(nodes), plans
    assert all(len(g) == len(set(g)) == 4 for g in groups.values()), groups
    assert len(set(groups[nodes[0]] + groups[nodes[1]])) == 8, groups
    assert page.evaluate("""() => {
        const s = PBFCruxFlow.snapshot;
        return s.crosswalks.length === 2 && s.crosswalks.every(c =>
            c.connected && c.tags.crossing === 'marked' && c.geometry.length === 2 &&
            s.pedestrianLinks.some(l => l.isCrossing && l.crossingId === c.id));
    }"""), 'two connected crossings required'

    def markers():
        return page.evaluate('PBFCruxFlow.pickMarkers')

    def verify_markers():
        current = markers()
        assert sorted(c['id'] for c in current['centers']) == sorted(nodes), current
        actual = sorted((str(g['nodeId']), g['id']) for g in current['signals'])
        assert actual == sorted((n, g) for n in nodes for g in groups[n]), current
        return current

    def inspect_labels():
        # Wait for the actual paint, not merely the camera's new coordinates.
        page.evaluate("() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done())))")
        if version == '0.933.6':
            return []
        # The four cardinal directions are known from the upstream lane ends.
        # No compass helper, hit-test helper or signal yaw is used as the oracle.
        return page.evaluate("""nodes => {
            const cf = PBFCruxFlow, s = cf.snapshot, spots = cf.annotations;
            const assert = (ok, msg) => { if (!ok) throw Error(msg) };
            const boxes = spots.filter(x => x.box).map(x => x.box);
            boxes.forEach((a,i) => {
                assert(a.x >= 0 && a.y >= 0 && a.x+a.w <= innerWidth &&
                       a.y+a.h <= innerHeight, 'badge outside viewport');
                for (const b of boxes.slice(i+1)) {
                    assert(a.x+a.w <= b.x || a.y+a.h <= b.y ||
                           b.x+b.w <= a.x || b.y+b.h <= a.y, 'overlapping badges');
                }
            });
            const records = spots.filter(x => x.kind === 'signal');
            assert(records.length === 8, 'missing signal annotations');
            for (const r of records) {
                const g = s.signalGroups.find(g => g.id === r.id);
                const [a,b] = s.lanes.find(l => l.id === g.laneIds[0]).points;
                const dx = a.x-b.x, dz = a.z-b.z;
                const expected = Math.abs(dx) > Math.abs(dz) ?
                    (dx > 0 ? '東' : '西') : (dz > 0 ? '北' : '南');
                const junction = 'J0' + (1 + nodes.indexOf(String(g.nodeId)));
                assert(r.source === expected && r.node === junction, 'wrong approach ' + r.id);
                if (r.box) assert([g.id, expected, junction].every(t => r.title.includes(t)),
                                  'wrong badge contents ' + r.title);
                assert(r.arrows.every(v => g.laneIds.includes(v.laneId)), 'wrong arrow lane');
            }
            for (const node of ['J01','J02']) {
                const subset = records.filter(r => r.node === node);
                assert(subset.some(r => r.box), 'all badges hidden ' + node);
                assert(subset.some(r => r.arrows.length), 'missing lane arrows ' + node);
                assert(subset.filter(r => r.front).length === (cf.mode === '2D' ? 4 : 2),
                       'unexpected number of visible signal faces');
            }
            return records;
        }""", nodes)

    def close_drawer():
        if page.locator('#pj-drawer').get_attribute('aria-hidden') == 'false':
            page.keyboard.press('Escape')
        page.locator('#pj-drawer').wait_for(state='hidden')

    def click_at(marker):
        rect = page.locator('#pj-canvas').bounding_box()
        x, y = rect['x'] + marker['x'], rect['y'] + marker['y']
        assert page.evaluate('([x,y]) => document.elementFromPoint(x,y)?.id', [x,y]) == 'pj-canvas'
        if touch:
            page.touchscreen.tap(x, y)
        else:
            page.mouse.click(x, y)

    def check_panel(index, expected=None):
        page.locator('#pj-control-group').wait_for(state='visible')
        assert page.locator('#pj-drawer').get_attribute('aria-hidden') == 'false'
        assert page.locator('#pj-control-section').evaluate('d => d.open')
        node = nodes[index]
        selected = page.evaluate('PBFCruxFlow.selectedSignal')
        assert page.evaluate('PBFCruxFlow.controlNode') == node
        assert selected in groups[node] and (expected is None or selected == expected), selected
        assert page.locator('#pj-control-group').is_enabled()
        button = page.locator('#pj-control-group .tile-label').inner_text()
        assert selected == button, (selected, button)
        status = page.locator('#pj-control-status').inner_text()
        assert f'J{index + 1:02}' in status and selected in status, status
        rows = page.locator('#pj-control-states .pj-phase-row')
        assert rows.count() == len(groups[node])
        texts = rows.all_inner_texts()
        assert all(any(g in text for text in texts) for g in groups[node]), texts
        assert selected in page.locator('#pj-control-states [aria-pressed="true"]').inner_text()
        return selected

    def select_signal(index, current):
        # Deliberately pick a non-default signal to expose a spurious center hit.
        target = groups[nodes[index]][-1]
        click_at(next(s for s in current['signals'] if s['id'] == target))
        check_panel(index, target)

    def set_layers(visible):
        if not page.locator('#pj-layer-section').evaluate('d => d.open'):
            activate('#pj-layer-section > summary')
        for layer, key in [('signals', 'signals'), ('show-candidates', 'centers')]:
            button = '#pj-' + layer + '-tile'
            activate(button)
            assert page.locator(button).get_attribute('aria-pressed') == str(visible).lower()
            assert bool(markers()[key]) == visible, key

    close_drawer()
    initial = verify_markers()
    inspect_labels()
    assert page.evaluate('PBFCruxFlow.controlNode') == nodes[0]
    click_at(next(c for c in initial['centers'] if c['id'] == nodes[1]))
    previous = check_panel(1)
    activate('#pj-control-group')
    assert check_panel(1) != previous
    activate('#pj-view-cycle')
    close_drawer()
    assert page.evaluate("PBFCruxFlow.mode === '3D'")
    before = verify_markers()
    start_faces = inspect_labels()
    x, y = w // 3, h // 3
    if touch:
        cdp = page.context.new_cdp_session(page)
        for i in range(5):
            cdp.send('Input.dispatchTouchEvent', dict(
                type='touchMove' if i else 'touchStart',
                touchPoints=[dict(x=x+40*i, y=y-4*i)]))
        cdp.send('Input.dispatchTouchEvent', dict(type='touchEnd', touchPoints=[]))
        cdp.detach()
    else:
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x+160, y-16, steps=4)
        page.mouse.up()
    after = verify_markers()
    end_faces = inspect_labels()
    if start_faces:
        def visible(recs):
            return {r['id'] for r in recs if r['front']}
        assert visible(start_faces) != visible(end_faces), 'rotation did not reveal opposite faces'

    a, b = [next(c for c in m['centers'] if c['id'] == nodes[1]) for m in (before, after)]
    assert hypot(a['x']-b['x'], a['y']-b['y']) > 10, 'camera did not rotate'
    assert page.evaluate('PBFCruxFlow.controlNode') == nodes[1]
    assert page.locator('#pj-drawer').get_attribute('aria-hidden') == 'true'
    select_signal(0, after)
    set_layers(False)
    close_drawer()
    assert not markers()['signals'] and not markers()['centers']
    if version != '0.933.6':
        assert page.evaluate("PBFCruxFlow.annotations.every(r => r.kind !== 'signal' && r.kind !== 'center')")
    # Former target coordinates must not select a hidden junction or signal.
    click_at(next(s for s in after['signals'] if s['id'] == groups[nodes[1]][-1]))
    assert page.evaluate('PBFCruxFlow.controlNode') == nodes[0]
    assert page.evaluate('PBFCruxFlow.selectedSignal') == groups[nodes[0]][-1]
    close_drawer()
    activate('#pj-settings')
    set_layers(True)
    activate('#pj-renderer')
    page.wait_for_function("PBFCruxFlow.renderer.state === 'Canvas' && document.querySelector('#pj-gpu').hidden")
    close_drawer()
    restored = verify_markers()
    select_signal(1, restored)
    close_drawer()
    labels = inspect_labels()
    if labels:
        badge = next(r for r in labels if r['node'] == 'J01' and r.get('box'))
        box = badge['box']
        click_at(dict(x=box['x']+box['w']/2, y=box['y']+box['h']/2))
        check_panel(0, badge['id'])
        close_drawer()
    click_at(next(c for c in restored['centers'] if c['id'] == nodes[0]))
    check_panel(0)
    assert page.evaluate('PBFCruxFlow.simulation.elapsed') == elapsed
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.close()
    assert not errors, errors
    print(f"PASS {version} {w}x{h} {renderer['state']} → Canvas "
          f"{'touch' if touch else 'mouse'} 2D→3D rotation, hidden picks, 2 crossings, {groups}", flush=True)


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=Path(__file__).parent.parent)
    parser.add_argument('--all-sizes', action='store_true', help='include both tablet orientations')
    args = parser.parse_args()
    root = args.root.resolve()
    sys.path.insert(0, str(root / 'tests'))
    if (root / 'tests/browser_09337.py').is_file():
        from browser_09337 import BASE, SIZES, offline
    else:
        from browser_09336 import BASE, SIZES, offline
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),
                                    headless=True, args=['--use-angle=swiftshader',
                                                        '--enable-unsafe-swiftshader'])
        print('Chromium', browser.version, flush=True)
        for w, h in (SIZES if args.all_sizes else SIZES[:2]):
            exercise(browser, root, w, h)
        browser.close()
