from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]
html=(root/'sim_drive_v0.84.2.1.html').read_text()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'])
 for w,h in [(390,844),(844,390),(768,1024),(1024,768)]:
  c=b.new_context(viewport={'width':w,'height':h},is_mobile=True,has_touch=True,device_scale_factor=2)
  p=c.new_page(); errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.set_content(html)
  p.locator('#settings').tap();p.locator('#garageSection summary').tap()
  for id,m in [('sport',1180),('suv',1950),('truck',3200),('sedan',1350)]:
   button=p.locator('[data-vehicle='+id+']');button.tap()
   assert p.evaluate('activeVehicle')==id
   assert p.evaluate('cfg.mass')==m
   assert button.get_attribute('aria-pressed')=='true'
   assert p.locator('#vehicleChoices button[aria-pressed=true]').count()==1
   assert p.evaluate('paused')
  assert not errors,errors
  p.locator('[data-vehicle=sport]').tap()
  if w==390:p.screenshot(path=str(root.parent/'sim_drive_v0.83_mobile.png'))
  p.locator('#shade').tap(position={'x':5,'y':h//2});assert not p.evaluate('paused')
  print('PASS touch taps, selected state, mass, drawer',w,h);c.close()
 b.close()
