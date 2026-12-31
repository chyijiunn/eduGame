"""CruxFlow v0.935.4 offline Chromium regression with a real Worker and IndexedDB.

From the root of the unpacked app, with Python 3.10+ and Playwright installed,
CHROMIUM_PATH=/path/to/chromium python -B tests/ai-0934.py
Set JSCAD_MODELING to an optional local @jscad/modeling 2.12.1 browser bundle.
Set CRUX_CANVAS=1 to exercise the Canvas fallback or JSCAD_PRELOAD=1 to inject the same
local JSCAD bundle before startup on constrained hosts. Default is WebGL with no preload.
Each viewport gets its own temporary origin storage. Only synthetic roads are used.
"""
from argparse import ArgumentParser
import json
import os
from pathlib import Path
from time import monotonic

from playwright.sync_api import sync_playwright

from browser_09337 import BASE, SIZES, fixture, offline

ROOT = Path(__file__).resolve().parents[1]
TRAINING = dict(episodes=2, duration=40, decision=2, seed=417)
STATUS = '[data-ai-status]'
MODE = '#pj-control-mode'
LIVE = '[data-ai-live]'
STORAGE = '[data-ai-storage]'
AI = '#pj-ai-section'


def two_junctions():
    """Add a second controlled intersection 34 m east on the same road."""
    data = fixture(False)
    roads = data['elements']
    data['simDrivePackage']['name'] = 'Synthetic paired intersections'
    east = next(x for x in roads if x['type'] == 'way' and x['id'] == 103)
    east['nodes'] = [1, 920, 3]
    for i, z in enumerate([0, 200, -200], 920):
        roads.append(dict(type='node', id=i, lat=23 + z / 111195,
                          lon=120 + 34 / (111320 * .9205),
                          tags={} if z else dict(highway='traffic_signals')))
        if z:
            roads.append(dict(type='way', id=i + 10, nodes=[920, i],
                              tags={**east['tags'], 'name': 'Side road'}))
    return data


def exercise(browser, width, height):
    touch = width <= 1024
    context = browser.new_context(viewport=dict(width=width, height=height),
                                  is_mobile=touch, has_touch=touch,
                                  service_workers='block', accept_downloads=True)
    context.route('**/*', lambda route: offline(ROOT, route))
    if os.environ.get('JSCAD_MODELING'):
        # Keep the actual geometry library even on heavily loaded test hosts
        # where an intercepted file request can miss the app's local deadline.
        if os.environ.get('JSCAD_PRELOAD')=='1':
            context.add_init_script(path=os.environ['JSCAD_MODELING'])
        context.route('**/libs/jscad/jscad-modeling.min.js', lambda route: route.fulfill(
            path=os.environ['JSCAD_MODELING'], content_type='application/javascript'))
    page = context.new_page()
    page.set_default_timeout(int(os.environ.get('CRUX_TEST_TIMEOUT', '30000')))
    errors, workers = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('worker', lambda worker: workers.append(worker.url))
    result = dict(size=[width, height], touchEmulation=touch,
                  libraryPreload=bool(os.environ.get('JSCAD_MODELING')) and os.environ.get('JSCAD_PRELOAD')=='1')

    def click(selector):
        element = page.locator(selector)
        element.tap() if touch else element.click()

    def text(selector):
        element = page.locator(selector)
        element.wait_for(state='visible')
        return element.inner_text().strip()

    def expand(selector):
        if not page.locator(selector).evaluate('x=>x.open'):
            click(selector + ' > summary')

    def build():
        page.wait_for_url(BASE + 'cruxflow/index.html')
        page.wait_for_function('!!window.PBFCruxFlow && !document.querySelector("#pj").hidden')
        if page.locator('#pj-drawer').get_attribute('aria-hidden') == 'true':
            click('#pj-settings')
        expand('#pj-scene-section')
        click('#pj-build')
        page.wait_for_function('PBFCruxFlow.running && PBFCruxFlow.simulation.signals.length === 2')
        if os.environ.get('JSCAD_MODELING'):
            page.wait_for_function('PBFJunctionModels.ready')
        expand(AI)
        expand('#pj-ai-section > details:has([data-ai-storage])')
        page.locator(STORAGE).wait_for(state='visible')

    def hide_drawer():
        if touch:
            page.touchscreen.tap(8, height // 2)
        else:
            page.keyboard.press('Escape')
        page.wait_for_function('document.querySelector("#pj-drawer").inert')

    def reset():
        hide_drawer()
        click('#pj-quick-reset')
        assert page.evaluate('!PBFCruxFlow.running && PBFCruxFlow.simulation.elapsed===0')
        click('#pj-settings')

    def download(selector='[data-ai="export"]'):
        with page.expect_download() as dl:
            click(selector)
        return json.loads(dl.value.path().read_text(encoding='utf-8'))

    def set_training():
        for name, value in TRAINING.items():
            page.locator('[data-ai-field="' + name + '"]').fill(str(value))
        random = '[data-ai="random"]'
        if page.locator(random).get_attribute('aria-pressed') == 'true':
            click(random)
        assert page.locator(random).get_attribute('aria-pressed') == 'false'

    def records():
        # Read only committed automatic records in this isolated test browser.
        rows = page.evaluate("""async () => {
          if (!(await indexedDB.databases()).some(d=>d.name==='CruxFlow-DQN')) return [];
          const read = req => new Promise((resolve,reject) => {
            req.onsuccess=()=>resolve(req.result);
            req.onerror=()=>reject(req.error);
          });
          const db=await read(indexedDB.open('CruxFlow-DQN',1));
          try {
            const store=db.transaction('checkpoints').objectStore('checkpoints');
            const range=IDBKeyRange.bound('auto:1:', 'auto:1;', false, true);
            return await read(store.getAll(range));
          } finally { db.close(); }
        }""")
        return [json.loads(row) for row in rows]

    def capacity_fixture(add):
        # Only for the failure path. This isolated profile already has one real
        # trained model. The inert rows share no location keys with either junction.
        return page.evaluate("""async add => {
          const read=req=>new Promise((resolve,reject)=>{
            req.onsuccess=()=>resolve(req.result);
            req.onerror=()=>reject(req.error);
          });
          const db=await read(indexedDB.open('CruxFlow-DQN',1));
          try {
            const tx=db.transaction('checkpoints','readwrite');
            const store=tx.objectStore('checkpoints');
            const done=new Promise((resolve,reject)=>{
              tx.oncomplete=()=>resolve(); tx.onabort=()=>reject(tx.error);
            });
            for(let i=1;i<96;i++){
              const key='auto:1:capacity-test-'+i;
              if(add)store.add(JSON.stringify({schema:1,key,node:'test-'+i,
                city:'Synthetic',label:'capacity-'+i,saved:0}),key);
              else store.delete(key);
            }
            const count=await read(store.count());
            await done;
            return count;
          } finally { db.close(); }
        }""", add)

    def select_other():
        hide_drawer()
        click('#pj-quick-reset')
        # Reset clears annotation hit targets until the next paint. A projected
        # geometric center can exist before that marker is clickable.
        point = page.wait_for_function('''id => {
            const a=PBFCruxFlow.annotations.find(n=>n.kind==='center' && n.id===id);
            if(a && document.elementFromPoint(a.point.x,a.point.y)?.id==='pj-canvas')
              return a.point;
        }''', arg=secondary).json_value()
        page.mouse.click(point['x'], point['y'])
        page.wait_for_function('id=>PBFCruxFlow.controlNode===id', arg=secondary)
        expand(AI)

    def modes():
        return page.evaluate("""Object.fromEntries(
          PBFCruxFlow.simulation.signals.map(s=>[s.nodeId,s.mode]))""")

    def active(count):
        page.wait_for_function("""n=>document.querySelector('[data-ai-live]').dataset.count==n &&
            PBFCruxFlow.simulation.signals.filter(s=>s.mode==='dqn').length===n""", arg=count)
        page.locator('#pj-drawer.open').wait_for(state='visible')
        assert 'DQN' in text(MODE), text(MODE)
        assert text(LIVE) and text(STORAGE)
        assert page.locator(AI).evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')

    def train(expect_full=False, prior=None):
        set_training()
        start = monotonic()
        with page.expect_worker(predicate=lambda w: w.url.startswith(BASE + 'junction/dqn-worker.js')):
            click('[data-ai="start"]')
        page.wait_for_function('!document.querySelector("[data-ai=stop]").matches(":enabled")',
                               timeout=180000)
        elapsed = round(monotonic() - start, 3)
        page.wait_for_function("""() => /自動儲存|錯誤|失敗|無法/.test(
             document.querySelector('[data-ai-status]').textContent)""", timeout=180000)
        print(width, text(STATUS), text(LIVE), text(STORAGE), flush=True)
        if expect_full:
            assert '自動儲存失敗' in text(STATUS) and '已滿' in text(STATUS), text(STATUS)
            return text(STATUS)
        assert '自動儲存' in text(STATUS) and '失敗' not in text(STATUS), text(STATUS)
        total = 4 if prior else 2
        assert f'訓練 #{total}' in text('[data-ai-result]'), text(STATUS)
        assert page.locator('[data-ai-chart] polyline').count() == 2
        assert not page.evaluate('PBFCruxFlow.running')
        out = download()
        assert out['version'] == '0.935.4'
        cp = out['checkpoint']
        assert all(cp['config'][k] == v for k, v in TRAINING.items())
        assert cp['config']['random'] is False
        assert cp['steps'] == 20 * total and cp['episodes'] == total
        assert cp['updates'] == (50 if prior else 25)
        assert len(cp['history']) == (3 if prior else 2) and len(cp['replay']) == 40
        assert str(cp['node']) == page.evaluate('PBFCruxFlow.controlNode')
        assert all(r['decisions'] == 20 for r in cp['history'])
        saved = next(r for r in records() if r['node'] == cp['node'])
        assert out['automatic'] == saved
        assert saved['schema'] == 1 and saved['accepted']
        assert saved['latest']['online'] == cp['online']
        assert all(saved['latest'][k] == cp[k] for k in ('config', 'steps', 'updates', 'episodes'))
        assert saved['latest']['history'] == cp['history'][-1:] and not saved['latest']['replay']
        assert saved['actions'] == cp['actions']
        gate = saved['gate']
        samples, older = gate['samples'], gate['previous']
        assert len(samples) == 3 and len({r['seed'] for r in samples}) == 3
        safe = all(r['rejected'] == 0 and r['incidents'] <= r['baseline'] for r in samples)
        if prior:
            assert cp['history'][0] == prior['latest']['history'][-1]
            assert prior['latest']['online'] != cp['online']
            assert saved['revision'] == prior['revision'] + 1
            assert [r['seed'] for r in older] == [r['seed'] for r in samples]
            assert all(r['baseline'] == o['baseline'] for r, o in zip(samples, older))
            safe = safe and all(r['incidents'] <= o['incidents'] for r, o in zip(samples, older))
            assert gate['safe'] == safe
            assert gate['pass'] == (safe and gate['score'] >= gate['old'])
            assert saved['previous'] == (None if gate['pass'] else prior['latest'])
        else:
            assert gate['safe'] and gate['pass'] and safe and not older
            assert saved['previous'] is None
        seen = {row['seed'] for row in cp['history']}
        assert seen.isdisjoint(row['seed'] for row in samples)
        return cp, elapsed

    def study():
        expand('#pj-event-section')
        return download('#pj-export-study')

    def trace(batches):
        # Advance the paused foreground simulation, preserving the actual controller.
        reset()
        active(1)
        page.evaluate('steps=>steps.forEach(n=>PBFCruxFlow.step(n))', batches)
        trial = study()
        assert trial['mode'] == 'dqn' and len(trial['ai']) == 1
        assert abs(trial['elapsed'] - 60) < 1e-7
        ai = trial['ai'][0]
        assert ai['node'] == primary and ai['decisions'] == 30 and ai['time'] == 58, ai
        assert ai['changes'] > 0, ai
        log = trial['phaseLog']
        assert all(row['kind'] != 'dqn-fallback' for row in log)
        changes = [r for r in log if r['kind'] == 'request-green']
        assert len(changes) == ai['changes']
        assert all(r['nodeId'] == primary and r['group'] in cp['actions'] for r in changes)
        # A request alone does not prove that a physical signal advanced.
        first = changes[0]
        sequence = [r for r in log if r['nodeId'] == primary and r['time'] >= first['time']]
        yellow = next(r for r in sequence if r['kind'] == 'yellow')
        red = next(r for r in sequence if r['kind'] == 'all-red')
        served = next(r for r in sequence if r['kind'] in ('green','walk'))
        assert red['time'] - yellow['time'] >= 2.999
        assert served['time'] - red['time'] >= 1.999
        assert ('@walk' if served['kind'] == 'walk' else served['group']) == first['group']
        return dict(ai=ai, log=log, first=[first, yellow, red, served])

    try:
        page.goto(BASE + 'index.html')
        page.wait_for_function('!!window.driveLab')
        page.evaluate('data=>driveLab.load(data)', two_junctions())
        page.wait_for_function('!driveLab.scene.empty')
        page.evaluate('driveLab.pause(true); car.x=car.z=0')
        click('#settings')
        click('details:has(#raceCycles) > summary')
        click('#pj-launch')
        build()
        assert page.evaluate('PBFCruxVersion.version') == '0.935.4'
        primary = page.evaluate('PBFCruxFlow.controlNode')
        secondary = next(n for n in modes() if n != primary)
        assert modes() == {primary: 'fixed', secondary: 'fixed'}
        assert not records()
        cp, elapsed = train()
        active(1)
        assert modes() == {primary: 'dqn', secondary: 'fixed'}
        result.update(node=primary, steps=cp['steps'], updates=cp['updates'],
                      workerWallSeconds=elapsed, trained=text(STATUS), storage=text(STORAGE))
        original = records()
        assert len(original) == 1
        page.reload()
        build()
        active(1)
        assert primary == page.evaluate('PBFCruxFlow.controlNode')
        assert modes() == {primary: 'dqn', secondary: 'fixed'}
        # Observe a live requestAnimationFrame run before advancing any ticks by hand.
        page.wait_for_function("+document.querySelector('[data-ai-live]').dataset.decisions>0")
        result.update(afterReload=modes(), realtime=text(LIVE))
        assert records() == original
        print(width, 'active after reload', text(LIVE), flush=True)
        reloaded = download()
        assert reloaded['automatic'] == original[0] and reloaded['checkpoint'] is None
        assert reloaded['automatic']['latest']['online'] == cp['online']
        result.update(reloadedWeightsEqual=True)
        first = trace([600])
        second = trace([10] * 60)
        assert first == second, (first, second)
        result.update(renderer=page.evaluate('PBFCruxFlow.renderer.state'),
                      geometry=page.evaluate('PBFCruxFlow.simulation.geometryMode'),
                      at60s=first['ai'], firstTransition=first['first'],
                      batchReplayEqual=True)
        page.wait_for_function("document.querySelector('[data-ai-live]').dataset.decisions=='30'")
        click(MODE)
        assert modes() == {primary: 'fixed', secondary: 'fixed'}, modes()
        assert '固定' in text(MODE)
        before = study()
        page.evaluate('PBFCruxFlow.step(100)')
        after = study()
        assert before['ai'] == after['ai'] and after['mode'] == 'fixed'
        assert not any(r['kind'] == 'request-green' for r in after['phaseLog'][len(before['phaseLog']):])
        result.update(switchedTo=after['mode'], freshRequestsIn10s=0)
        if not touch:
            select_other()
            assert capacity_fixture(True) == 96
            failure = train(expect_full=True)
            usage = text(STORAGE)
            assert '96 / 96' in usage, usage
            assert capacity_fixture(False) == 1
            assert records() == original
            result['capacity'] = dict(existing=96, status=failure, usage=usage, earlierRecordUnchanged=True)
            page.reload()
            build()
            active(1)
            assert modes() == {primary: 'dqn', secondary: 'fixed'}
            select_other()
            cp2, _ = train()
            active(2)
            assert cp2['node'] == secondary
            assert len(records()) == 2 and original[0] in records()
            page.reload()
            build()
            active(2)
            assert all(state == 'dqn' for state in modes().values())
            result['bothReloaded'] = modes()
            result['storageTwo'] = text(STORAGE)
            # Cancel first, then remove only the second local model via the picker.
            both = records()
            key = next(row['key'] for row in both if row['node'] == secondary)
            page.locator('[data-ai-picker]').select_option(value=key)
            page.once('dialog', lambda d: d.dismiss())
            click('[data-ai="forget"]')
            assert records() == both
            page.once('dialog', lambda d: d.accept())
            click('[data-ai="forget"]')
            active(1)
            assert modes() == {primary: 'dqn', secondary: 'fixed'}
            assert records() == original
            result['cancelRetainedBoth'] = True
            result['afterSecondRemoved'] = modes()
            # No in-memory full checkpoint survived the reload. Resume from the
            # compact first-node model and check both candidates on paired seeds.
            assert download()['checkpoint'] is None
            resumed, _ = train(prior=original[0])
            active(1)
            gate = records()[0]['gate']
            result['resume'] = dict(episodes=resumed['episodes'], steps=resumed['steps'],
                                    updates=resumed['updates'], accepted=gate['pass'],
                                    score=gate['score'], priorScore=gate['old'],
                                    safe=gate['safe'], pairedSeeds=[s['seed'] for s in gate['samples']])
        assert all(w == BASE + 'junction/dqn-worker.js?v=09354' for w in workers)
        assert not errors, errors
        result.update(workers=len(workers), pageErrors=errors)
        print('PASS', width, height, flush=True)
        return result
    except Exception:
        print('FAIL', width, errors, page.evaluate("""() => ({
          mode:document.querySelector('#pj-control-mode')?.innerText,
          status:document.querySelector('[data-ai-status]')?.innerText,
          live:document.querySelector('[data-ai-live]')?.outerHTML,
          storage:document.querySelector('[data-ai-storage]')?.innerText
        })"""), flush=True)
        raise
    finally:
        context.close()


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, help='write compact JSON evidence only after all checks')
    parser.add_argument('--width', type=int, choices=[w for w, _ in SIZES], help='run one viewport')
    options = parser.parse_args()
    with sync_playwright() as playwright:
        chromium = playwright.chromium.launch(
            executable_path=os.environ.get('CHROMIUM_PATH'), headless=True,
            args=(['--disable-webgl', '--disable-gpu'] if os.environ.get('CRUX_CANVAS')=='1'
                  else ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']))
        results = [exercise(chromium, w, h) for w, h in SIZES if options.width in (None, w)]
        summary = dict(chromium=chromium.version, training=TRAINING, runs=results)
        chromium.close()
    report = json.dumps(summary, ensure_ascii=False, indent=2) + '\n'
    if options.output:
        options.output.write_text(report, encoding='utf-8')
    print(report)
