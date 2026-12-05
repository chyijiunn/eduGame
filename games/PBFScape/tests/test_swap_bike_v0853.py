from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox']);p=b.new_page(viewport={'width':1280,'height':800});errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content((root/'sim_drive_v0.85.3.html').read_text());p.evaluate('driveLab.pause(true);openVerticalTest();driveLab.pause(true);traffic.enabled=false;traffic.agents=[]')
 result=p.evaluate('''()=>{car.x=-60;car.z=12;car.y=5.5+radius+rest+cfg.cg-.42;car.yaw=.02;car.vx=2;car.vz=4;simTime=123;let old=scene,spawn=scene.spawn;selectVehicle('motorcycle');return {x:car.x,z:car.z,yaw:car.yaw,y:car.y,same:scene===old&&scene.spawn===spawn,speed:Math.hypot(car.vx,car.vz),wheels:wheel.length,sim:simTime,width:profile.width,mass:cfg.mass,level:currentRoad(car.x,car.z)?.level}}''');print(result);assert result['same'] and result['x']==-60 and result['z']==12 and result['yaw']==.02 and result['level']==1 and result['speed']==0 and result['wheels']==2 and result['sim']==123
 assert p.evaluate('''()=>{car.yaw=0;for(let i=0;i<600;i++)physics(DT);return wheel.every(w=>w.ground)&&Math.abs(wheel.reduce((s,w)=>s+w.load,0)/(cfg.mass*G)-1)<.03}''');print('PASS two actual contact points, static load equilibrium')
 result=p.evaluate('''()=>{keys.add('KeyW');for(let i=0;i<480;i++)physics(DT);keys.clear();return {speed:Math.hypot(car.vx,car.vz)*3.6,z:car.z,y:car.y,finite:Object.values(car).every(x=>typeof x!=='number'||Number.isFinite(x))}}''');print(result);assert result['finite'] and result['speed']>15 and result['z']>12
 p.evaluate('''()=>{keys.add('KeyS');for(let i=0;i<1200&&Math.hypot(car.vx,car.vz)>.65;i++)physics(DT);keys.clear()}''');assert p.evaluate('Math.hypot(car.vx,car.vz)<.7');print('PASS motorcycle accelerates and brakes')
 assert p.evaluate('''()=>{let x=car.x,z=car.z,yaw=car.yaw,old=scene;selectVehicle('suv');return car.x===x&&car.z===z&&car.yaw===yaw&&scene===old&&wheel.length===4&&Math.hypot(car.vx,car.vz)===0}''');print('PASS swap back retains position')
 p.evaluate('selectVehicle("motorcycle");hud();render(.016)');p.screenshot(path=str(root/'tests/motorcycle_preview.png'));assert not errors,errors;b.close()
