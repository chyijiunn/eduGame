from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]
# Browser DOM load: inline all scripts for test; no real network or persisted storage.
import re
html=(root/'index.html').read_text().replace('data-distribution="modular"','data-distribution="standalone"')
html=html.replace('<link rel="stylesheet" href="ui/style.css">','<style>'+(root/'ui/style.css').read_text()+'</style>')
html=re.sub(r'<script src="([^"\n]+)"></script>',lambda m:'<script>\n'+(root/m[1]).read_text()+'\n</script>',html)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox']);page=b.new_page(viewport={'width':1366,'height':768}); errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(html);page.evaluate('driveLab.pause(true)')
 assert page.evaluate('driveLab.traffic.edges===8');page.evaluate('driveLab.step(120*20)');assert page.evaluate('driveLab.traffic.agents.length>0 && driveLab.traffic.agents.every(a=>Number.isFinite(a.x+a.z+a.vx+a.vz))');print('PASS traffic fixed steps')
 assert page.evaluate("signalColor({offset:0},0)==='red' && signalColor({offset:0},Math.PI/2)==='green'");print('PASS signal phase')
 page.evaluate("raceStart('race');driveLab.pause(true);driveLab.step(120*50)");assert page.evaluate('driveLab.race.opponentIndex===driveLab.race.count');print('PASS AI completes course')
 page.evaluate("raceStart('trial');driveLab.pause(true);driveLab.step(370)");assert page.evaluate("driveLab.race.status==='running'");page.evaluate('for(let p of raceState.checkpoints){car.x=p.x;car.z=p.z;raceStep(DT)}');assert page.evaluate("driveLab.race.status==='finished' && raceState.finish>0");print('PASS checkpoint sequence and finish (injected positions)')
 page.evaluate('reset();traffic.enabled=false;traffic.agents=[];driveLab.step(120)');assert page.evaluate("driveLab.race.status==='free' && traffic.agents.length===0");print('PASS reset and disable')
 # direct isolated contact test with equal masses, velocities toward one another
 assert page.evaluate('''(()=>{let a={x:0,z:0,yaw:0,vx:0,vz:8,mass:1300},b={x:0,z:3.9,yaw:0,vx:0,vz:-4,mass:1300};let before=a.vz+b.vz;let hit=trafficContact(a,b);return hit&&Math.abs(a.vz+b.vz-before)<1e-8&&a.vz<b.vz})()''');print('PASS reciprocal impulse momentum')
 fixture='''({elements:[{type:'way',id:1,tags:{highway:'residential',width:'8',oneway:'yes'},geometry:[{lat:23,lon:120},{lat:23.001,lon:120}]},{type:'way',id:2,tags:{highway:'residential',width:'8'},geometry:[{lat:23.001,lon:120},{lat:23.001,lon:120.001}]},{type:'way',id:3,tags:{highway:'residential',width:'8',access:'private'},geometry:[{lat:23.001,lon:120.001},{lat:23.002,lon:120.001}]},{type:'node',id:4,lat:23.001,lon:120,tags:{highway:'traffic_signals'}}]})'''
 page.evaluate(f'driveLab.load({fixture});driveLab.pause(true);driveLab.step(1)');assert page.evaluate('driveLab.traffic.edges===3 && driveLab.traffic.signals===1');print('PASS OSM graph one-way/private and signal')
 for w,h in [(1366,768),(390,844),(844,390),(768,1024),(1024,768)]:
  page.set_viewport_size({'width':w,'height':h});page.wait_for_timeout(70);assert page.evaluate('document.documentElement.scrollWidth<=innerWidth');page.click('#settings');assert page.locator('#drawer').evaluate('(e)=>e.getBoundingClientRect().width<=innerWidth');page.keyboard.press('Escape');page.evaluate('driveLab.pause(true)');page.click('#mini');page.wait_for_timeout(50);a=page.evaluate('driveLab.map');page.click('#mini');page.wait_for_timeout(50);c=page.evaluate('driveLab.map');assert abs(a['pixelsPerMeter']-c['pixelsPerMeter'])<1e-6; print('PASS viewport',w,h)
 assert not errors, errors;print('PASS no page errors');b.close()
