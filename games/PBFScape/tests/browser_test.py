from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
html=(root/'browser_fixture.html').read_text()
for name in ('core.js','bridge.js'):
    html=html.replace(f'<script src="../junction/{name}"></script>', '<script>'+ (root.parent/'junction'/name).read_text()+'</script>')
html=html.replace('<link rel="stylesheet" href="../junction/style.css">','<style>'+(root.parent/'junction/style.css').read_text()+'</style>')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
    for w,h in [(1366,768),(390,844),(768,1024),(1024,768)]:
        page=browser.new_page(viewport={'width':w,'height':h},accept_downloads=True,has_touch=w<800)
        errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
        page.set_content(html);page.locator('#pj-launch').click();page.wait_for_function('window.isPaused()');page.locator('#pj-settings').click()
        page.locator('#pj-build').click();page.wait_for_function('window.PBFJunctionPreview.snapshot?.entryPoints.length===4');page.wait_for_timeout(240)
        assert page.locator('#pj').is_visible()
        page.locator('#pj-settings').click();page.locator('#pj-3d').click();page.locator('#pj-shade').click(position={'x':5,'y':5});page.wait_for_timeout(220);page.wait_for_function('window.PBFJunctionPreview.mode==="3D"');box=page.locator('#pj-canvas').bounding_box();page.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2);page.mouse.down();page.mouse.move(box['x']+box['width']/2+45,box['y']+box['height']/2+25,steps=5);page.mouse.up();page.mouse.wheel(0,-100)
        page.locator('#pj-settings').click();page.locator('#pj-2d').click();page.locator('#pj-reset').click();page.keyboard.press('Escape');page.wait_for_timeout(240)
        # With fit, entry north is near top center. Use actual projection and snapshot to calculate pixel.
        coords=page.evaluate('''()=>{let el=document.getElementById('pj-canvas'),b=el.getBoundingClientRect(),q=PBFJunctionPreview.snapshot.entryPoints[0],z=Math.min(b.width,b.height)/(2*150+36);return {x:b.x+b.width/2+q.x*z,y:b.y+b.height/2-q.z*z}}''')
        page.mouse.click(coords['x'],coords['y']);page.locator('#pj-entry').wait_for(state='visible')
        page.locator('#pj-car').evaluate('(el)=>{el.value=600;el.dispatchEvent(new Event("input"))}');assert page.evaluate('PBFJunctionPreview.snapshot.entryPoints.some(e=>e.vehicleDemand===600)')
        page.locator('#pj-entry-close').click();assert page.locator('#pj-drawer').is_visible();page.keyboard.press('Escape');page.wait_for_function('!document.getElementById("pj-drawer").classList.contains("open")');assert page.locator('#pj-drawer').get_attribute('inert') is not None;page.locator('#pj-settings').click()
        with page.expect_download() as d:page.locator('#pj-export').click()
        assert d.value.suggested_filename=='junction.json'
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.locator('#pj-back').click();assert page.locator('#pj').is_hidden();assert page.evaluate('!isPaused()');assert not errors,errors
        print(f'PASS fixture Chromium {w}x{h}: open, build, 3D drag, 2D, demand, drawer, export, resume')
        page.close()
    browser.close()
