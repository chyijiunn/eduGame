from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]
html=(root/'sim_drive_v0.84.0.1.html').read_text()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
 p=b.new_page(viewport={'width':1366,'height':768});errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html);p.evaluate('driveLab.pause(true);traffic.enabled=false;traffic.agents=[]')
 assert p.evaluate('daylight()===1 && !headlights() && !isRaining()')
 p.evaluate('env.hour=0');assert p.evaluate('daylight()===0 && headlights()');p.evaluate('env.lights="off"');assert not p.evaluate('headlights()');p.evaluate('env.lights="auto";env.cycle=true;env.hour=23.99;driveLab.step(120)');assert p.evaluate('Math.abs(env.hour-.0233333333)<1e-7');print('PASS clock fixed step, wrap, automatic lights')
 results=p.evaluate('''()=>{env.cycle=false;env.hour=12;let out=[];for(let w of [1,.58]){cfg.weather=w;reset();driveLab.step(600);driveLab.key('KeyW',true);driveLab.step(480);driveLab.key('KeyW',false);out.push({speed:Math.hypot(car.vx,car.vz)*3.6,asphalt:terrain(-22,-90,1).mu,grass:terrain(57,-50,1).mu,gravel:terrain(57,22,1).mu,concrete:terrain(-64,36,1).mu})}return out}''')
 dry,wet=results;assert wet['speed']<dry['speed'];assert abs(wet['asphalt']/dry['asphalt']-.58)<1e-8;assert abs(wet['grass']/dry['grass']-.58*.86)<1e-8;assert abs(wet['gravel']/dry['gravel']-.58*.91)<1e-8;assert abs(wet['concrete']/dry['concrete']-.58*.88)<1e-8;print('PASS rain physics',results)
 assert p.evaluate('''()=>{let old=scene;scene={kind:'city',markGrid:new Map([['0,0',[{a:v(0,0,0),b:v(0,0,10),w:.2}]]])};let on=weatherFactor('柏油',0,1),off=weatherFactor('柏油',1,1);scene=old;return Math.abs(on/off-.72)<1e-9}''');print('PASS wet marking factor')
 p.evaluate('cfg.weather=1;env.hour=12;env.fog=false;reset();driveLab.pause(true)');p.wait_for_timeout(150);p.screenshot(path=str(root.parent/'sim_drive_v0.83_day.png'))
 p.evaluate('cfg.weather=.58;env.hour=0;env.fog=true;env.lights="auto"');p.wait_for_timeout(150);p.screenshot(path=str(root.parent/'sim_drive_v0.83_night.png'))
 p.click('#settings');p.locator('#environmentSection summary').click();p.locator('#audioToggle').click();p.wait_for_function('audioEnabled && audio.ac.state==="running"');assert p.evaluate('audio.master.gain.value<.001');p.keyboard.press('Escape');p.wait_for_timeout(250);assert p.evaluate('audio.master.gain.value>0.1');assert p.evaluate('''()=>{car.rpm=1000;car.engineLoad=0;let a=audioTargets();car.rpm=4000;car.engineLoad=1;let b=audioTargets();car.shift=.2;let c=audioTargets();return b.hz>a.hz&&b.engine>a.engine&&c.engine<b.engine&&b.rain>0}''');p.click('#settings');p.wait_for_timeout(350);assert p.evaluate('audio.master.gain.value<.005');p.locator('#audioToggle').click();assert not p.evaluate('audioEnabled');print('PASS Web Audio context, RPM/load/shift targets, pause and toggle (not acoustic measurement)')
 assert not errors,errors;b.close()
