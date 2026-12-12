"""Offline real dedicated Blob Worker, inlined source; deployment-origin IndexedDB unverified."""
from pathlib import Path
import json, mimetypes, os, re
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
# reuse the exact previous two-intersection source fixture without executing its test
exec((root/'tests/integration_0932.py').read_text().split('with sync_playwright() as p:')[0].split('BASE=')[1].split('\n',1)[1])
base='https://test.invalid/eduGame/games/PBFScape/'
try:
 with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    for w,h in [(1366,768),(390,844),(768,1024),(1024,768)]:
        page=browser.new_page(viewport={'width':w,'height':h},accept_downloads=True,has_touch=w<800);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        def serve(route):
            url=route.request.url.split('?')[0]
            if url.endswith('/libs/jscad/jscad-modeling.min.js'):return route.fulfill(body=(root/'tests/model-api-fixture.cjs').read_text()+';window.jscadModeling=window.TEST_MODEL_API;',content_type='application/javascript')
            if url.endswith('/eduGame/ga4.js'):return route.fulfill(body='',content_type='application/javascript')
            if url.startswith(base):
                f=root/url[len(base):]
                if f.is_file():return route.fulfill(path=str(f),content_type=mimetypes.guess_type(f)[0] or "application/octet-stream")
            route.fulfill(status=404,body='offline fixture')
        page.route('**/*',serve)
        html=(root/'index.html').read_text()
        def script(m):
            path=root/m[1].split('?')[0]
            return '<script>'+path.read_text().replace('</script',r'<\/script')+'</script>' if path.is_file() else ''
        html=re.sub(r'<script src="([^"]+)"></script>',script,html)
        html=re.sub(r'<link[^>]*href="([^"]+\.css[^"]*)"[^>]*>',lambda m:'<style>'+(root/m[1].split('?')[0]).read_text()+'</style>',html)
        # Administrative browser blocks navigation. Use same Worker code with imports inlined for a genuine offline dedicated Worker.
        sources=['version.js','core.js','demand.js','pedestrian-area.js','simulation.js','dqn.js','dqn-worker.js']
        worker='\n'.join((root/'junction'/f).read_text() for f in sources[:-1])+'\n'+re.sub(r'importScripts\([^;]+;','',(root/'junction'/sources[-1]).read_text())
        init='<base href="'+base+'"><script>Object.defineProperty(window,"localStorage",{value:{_m:new Map(),getItem(k){return this._m.get(k)??null},setItem(k,v){this._m.set(k,String(v))},removeItem(k){this._m.delete(k)}}});window.fetch=async()=>new Response(JSON.stringify({schema:1,maps:[]}),{status:200});const RealWorker=window.Worker;window.Worker=function(url){if(String(url).includes("dqn-worker"))return new RealWorker(URL.createObjectURL(new Blob(['+json.dumps(worker).replace('</script',r'<\/script')+'],{type:"application/javascript"})));return new RealWorker(url)};</script>'
        html=html.replace('<head>','<head>'+init,1);page.set_content(html,wait_until='load');page.wait_for_function('!!window.PBFJunctionPreview');page.evaluate('(data)=>driveLab.load(data)',fixture);page.wait_for_function('!driveLab.scene.empty');page.evaluate('driveLab.pause(true);car.x=0;car.z=0;driveLab.pause(false)')
        page.locator('#settings').click();page.locator('#raceCycles').locator('..').locator('summary').click();page.locator('#pj-launch').click();page.locator('#pj-build').click();page.wait_for_function('PBFCruxFlow.snapshot&&PBFCruxFlow.snapshot.signalGroups.some(g=>g.enabled)');page.wait_for_timeout(300)
        assert page.locator('#pj-info h3').first.text_content()=='PBFScape / CruxFlow · v0.933'
        assert page.locator('#helpSection h3.version').text_content()=='PBFScape · v0.933'
        ai=page.locator('#pj-ai-section');ai.locator('summary').first.click();assert ai.is_visible();assert ai.evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
        # real Worker; small controlled run, no synthetic curve injection
        def field(k,v):ai.locator('[data-ai-field='+k+']').fill(str(v))
        field('episodes',2);field('duration',20);field('decision',2);ai.locator('[data-ai=random]').click();ai.locator('[data-ai=start]').click();status=ai.locator('[data-ai-status]');page.wait_for_function('document.querySelector("[data-ai-status]").textContent.startsWith("已完成")||document.querySelector("[data-ai-status]").textContent.includes("錯誤")||document.querySelector("[data-ai-status]").textContent.startsWith("無法")',timeout=90000);assert '已完成' in status.inner_text(),status.inner_text();assert '訓練 #2' in ai.locator('[data-ai-result]').inner_text();assert ai.locator('svg polyline').count()==2
        # Opaque offline origin cannot establish a real deployment-origin IndexedDB; persistence intentionally unverified.
        ai.locator('[data-ai=save]').click();page.wait_for_function('document.querySelector("[data-ai-status]").textContent.includes("儲存")',timeout=8000)
        field('episodes',1);ai.locator('[data-ai=validate]').click();page.wait_for_function('document.querySelector("[data-ai-status]").textContent.includes("已完成獨立驗證")',timeout=90000)
        with page.expect_download() as dl:ai.locator('[data-ai=export]').click()
        out=json.loads(dl.value.path().read_text());assert out['version']=='0.933';assert out['checkpoint']['steps']==20;assert out['checkpoint']['updates']>0;assert len(out['validation'])==1;assert out['validation'][0]['seed']!=out['checkpoint']['history'][0]['seed'];assert out['checkpoint']['history'][0]['ai']['vehicle']['arrivals']==out['checkpoint']['history'][0]['fixed']['vehicle']['arrivals'];assert not errors,errors
        print(f'PASS {w}x{h}: real Worker, 2 episodes, replay update, validation, export, version (offline Blob Worker; IndexedDB unverified)',flush=True);page.close()
    browser.close()
finally:pass
