from pathlib import Path
from playwright.sync_api import sync_playwright
import os, math, mimetypes
root=Path(__file__).resolve().parents[1]
# Inline DOM test with in-memory Storage stand-in: browser navigation blocked by policy.
import json
html=(root/'sim_drive_v0.6.html').read_text()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox']); context=b.new_context(viewport={'width':1366,'height':768});errors=[]
 def launch(stored):
  p=context.new_page();p.on('pageerror',lambda e:errors.append(str(e)));p.evaluate("data=>{window.testStorage=data;Object.defineProperty(window,'localStorage',{value:{getItem:k=>testStorage[k]??null,setItem:(k,v)=>{testStorage[k]=String(v)},removeItem:k=>delete testStorage[k]}})}",stored);p.set_content(html);p.evaluate('driveLab.pause(true)');return p
 page=launch({'sim_drive-config-v03':json.dumps({'mass':1450,'torque':260,'drive':'FWD'})});assert page.evaluate("driveLab.config.mass===1450&&driveLab.config.drive==='FWD'");print('PASS v0.5 config migration (mock storage)')
 page.evaluate("$('defaults').click();traffic.enabled=false;traffic.agents=[];driveLab.pause(true)")
 stats={}
 for id in ['sedan','sport','suv','truck']:
  result=page.evaluate('''id=>{driveLab.selectVehicle(id);driveLab.pause(true);reset();traffic.agents=[];driveLab.step(600);let load=wheel.reduce((s,w)=>s+w.load,0),m=cfg.mass,geom=driveLab.vehicle;let resting=car.y;let ground=wheel.every(w=>w.ground);driveLab.key('KeyW',true);driveLab.step(480);driveLab.key('KeyW',false);let speed=Math.hypot(car.vx,car.vz)*3.6;driveLab.key('KeyS',true);let n=0;while(Math.hypot(car.vx,car.vz)>.65&&n<1200){driveLab.step(1);n++}driveLab.key('KeyS',false);return {m,load,ground,resting,speed,brakeSeconds:n/120,stopSpeed:Math.hypot(car.vx,car.vz)*3.6,geom,finite:Object.values(car).every(x=>typeof x!=='number'||Number.isFinite(x))}}''',id)
  assert result['finite'] and result['ground'] and abs(result['load']/(result['m']*9.81)-1)<.02, result
  assert result['speed']>15 and result['brakeSeconds']<10 and result['stopSpeed']<=2.34,result
  assert abs(result['geom']['wheelPos'][0][1]*2-result['geom']['profile']['wheelbase'])<1e-9
  stats[id]=result;print('PASS',id,'static N',round(result['load']), '4s km/h',round(result['speed'],2),'brake s',round(result['brakeSeconds'],2))
 assert stats['sport']['speed']>stats['sedan']['speed'] and stats['truck']['speed']<stats['sport']['speed']
 page.evaluate("driveLab.selectVehicle('sport');cfg.torque=555;paint='#6a8b6c';save();driveLab.selectVehicle('truck');cfg.mass=3500;save();driveLab.selectVehicle('sport')")
 assert page.evaluate("cfg.torque===555&&paint==='#6a8b6c'");stored=page.evaluate("testStorage");page.close();page=launch(stored);assert page.evaluate("activeVehicle==='sport'&&cfg.torque===555&&paint==='#6a8b6c'");page.evaluate("driveLab.selectVehicle('truck')");assert page.evaluate('cfg.mass===3500');page.evaluate("$('defaults').click()") ;assert page.evaluate('cfg.mass===3200');print('PASS per-car upgrades, paint, reinitialization with mock storage, selected-car reset')
 page.evaluate("raceStart('trial');driveLab.pause(true);driveLab.selectVehicle('sedan')");assert page.evaluate("raceState.status==='free'");page.evaluate("raceStart('trial');driveLab.pause(true);window.firstRaceKey=raceKey();raceCancel();driveLab.selectVehicle('sport');raceStart('trial');window.otherRaceKey=raceKey();driveLab.pause(true)");assert page.evaluate('firstRaceKey!==otherRaceKey');page.evaluate("$('drive').value='AWD';$('drive').dispatchEvent(new Event('change'))");assert page.evaluate("raceState.status==='free'");print('PASS race key separation and tuning invalidation')
 assert page.evaluate("(()=>{let before=terrain(-22,-90,1).mu;cfg.mu=1.4;return terrain(-22,-90,1).mu===before&&terrain(-22,-90).mu!==before})()");print('PASS AI surface grip independent of player tuning')
 page.evaluate('driveLab.pause(true)');page.click('#settings');page.locator('#garageSection summary').click();page.locator('#vehicleSelect').select_option('truck');page.screenshot(path=str(root.parent/'sim_drive_v0.6_preview.png'));page.keyboard.press('Escape')
 for w,h in [(390,844),(844,390),(768,1024),(1024,768)]:
  page.set_viewport_size({'width':w,'height':h});page.click('#settings');assert page.locator('#drawer').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1');assert page.evaluate('document.documentElement.scrollWidth<=innerWidth');page.keyboard.press('Escape');print('PASS garage viewport',w,h)
 assert not errors,errors;print('PASS no page errors');b.close()
