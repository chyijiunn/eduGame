"""Browser integration: inline exact assets; synthetic OSM map, no network/Rapier.
Not Safari, real phone or GPU hardware validation."""
from pathlib import Path
import re, json, os
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
fixture={'elements':[{'type':'node','id':1,'lat':23,'lon':120}]}
for i,(dx,dz) in enumerate([(0,300),(300,0),(0,-300),(-300,0)],2):
    fixture['elements'] += [{'type':'node','id':i,'lat':23+dz/111195,'lon':120+dx/(111320*.9205)},{'type':'way','id':100+i,'nodes':[1,i],'tags':{'highway':'residential','width':'12','surface':'asphalt','name':f'Road {i}'}}]
fixture['simDrivePackage']={'name':'Synthetic motorcycle and render fixture'}
def inline():
    h=(root/'index.html').read_text()
    def script(m):
        p=root/m[1].split('?')[0];return '<script>'+p.read_text().replace('</script',r'<\/script')+'</script>' if p.is_file() else ''
    h=re.sub(r'<script src="([^"]+)"></script>',script,h)
    h=re.sub(r'<link[^>]*href="([^"]+\.css[^\"]*)"[^>]*>',lambda m:'<style>'+(root/m[1].split('?')[0]).read_text()+'</style>',h)
    return h.replace('<head>','<head><script>Object.defineProperty(window,"localStorage",{value:{_m:new Map(),getItem(k){return this._m.get(k)??null},setItem(k,v){this._m.set(k,String(v))},removeItem(k){this._m.delete(k)}}});window.fetch=async()=>new Response(JSON.stringify({schema:1,maps:[]}));</script>',1)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    print('Chromium',b.version,flush=True)
    for w,h in [(1366,768),(390,844),(768,1024),(1024,768)]:
        page=b.new_page(viewport={'width':w,'height':h},has_touch=w<800)
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_content(inline(),wait_until='load');page.wait_for_function('!!window.driveLab');page.evaluate('(data)=>driveLab.load(data)',fixture);page.wait_for_function('!driveLab.scene.empty');page.evaluate('driveLab.pause(true);driveLab.selectVehicle("motorcycle");driveLab.pause(true);')
        page.wait_for_timeout(350)
        d=page.evaluate('driveLab.rendering');page.evaluate('resize();resize();resize()');page.wait_for_timeout(250);assert page.evaluate('driveLab.rendering.canvasResizes')==d['canvasResizes'],(w,h,d,page.evaluate('driveLab.rendering'))
        page.set_viewport_size({'width':w+20,'height':h});page.wait_for_timeout(250);assert page.evaluate('driveLab.rendering.canvasResizes')==d['canvasResizes']+1
        page.evaluate('''()=>{let e=document.querySelector('#gpuMode');e.value='canvas';e.dispatchEvent(new Event('change'))}''');page.wait_for_timeout(250)
        # Stationary, sample real Canvas output; no claim of detecting transient device-specific flashing.
        pixels=page.evaluate('''async()=>{let a=[];for(let i=0;i<12;i++){await new Promise(requestAnimationFrame);let d=ctx.getImageData(0,0,1,1).data;a.push(d[3]);}return a}''');assert all(v==255 for v in pixels),pixels
        # Direct diagonal pad control actual handler, no synthetic touch hardware claim.
        inp=page.evaluate('''()=>{let r=pad.getBoundingClientRect(),reach=(r.width-38)/2-3;padMove({clientX:r.left+r.width/2+reach,clientY:r.top+r.height/2-reach});let q=[analog,analogDrive];releasePad();return q}''');assert all(abs(v-1)<1e-6 for v in inp),inp
        page.evaluate('driveLab.pause(true);driveLab.key("KeyW",true);driveLab.step(120);driveLab.key("KeyW",false)');speed=page.evaluate('Math.hypot(car.vx,car.vz)*3.6');assert speed>2,speed
        page.locator('#settings').click();page.locator('#info').click();assert page.locator('#gpuRetry').count()==1;assert page.locator('#driveTimingInfo').count()==1;assert page.evaluate('document.querySelector("#helpSection h3.version").textContent.includes("0.933.2")');assert page.evaluate('document.documentElement.scrollWidth<=innerWidth');assert not errors,errors
        print(json.dumps({'viewport':[w,h],'rendererBeforeForce':'WebGL2' if d['active'] else 'Canvas','reason':d['reason'],'canvasResetSameSize':0,'canvasResetChangedSize':1,'opaqueSamples':len(pixels),'diagonalInput':inp,'customSpeedAfter1s':speed,'renderMs':page.evaluate('driveLab.timing.renderMs')},ensure_ascii=False),flush=True);page.close()
    b.close()
