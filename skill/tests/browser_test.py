"""Chromium functional test; desktop and emulated phone, not real iOS."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, tempfile, threading
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
ROOT=Path(__file__).resolve().parents[1]
dom_only=os.environ.get('DOM_ONLY')=='1'
html=(ROOT/'examples/friction-lab.html').read_text(encoding='utf-8')
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/examples/friction-lab.html'
with sync_playwright() as p:
    opts={'headless':True,'args':['--no-sandbox']}
    if os.environ.get('CHROMIUM_PATH'): opts['executable_path']=os.environ['CHROMIUM_PATH']
    browser=p.chromium.launch(**opts)
    for width,height,mobile in [(1366,768,False),(390,844,True),(768,1024,True)]:
        ctx=browser.new_context(viewport={'width':width,'height':height},is_mobile=mobile,has_touch=mobile,accept_downloads=True)
        page=ctx.new_page(); errors=[]; network=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.on('console',lambda m: errors.append(m.text) if m.type=='error' else None)
        page.on('request',lambda r: network.append(r.url) if r.url.startswith(('http:','https:')) and r.url!=url and not r.url.endswith('/favicon.ico') else None)
        if dom_only:
            page.evaluate("Object.defineProperty(window,'localStorage',{value:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}}})")
            page.set_content(html)
        else: page.goto(url)
        page.locator('#settings').click(); page.locator('#rate').select_option('10');page.locator('#close').click()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.locator('[data-mode=research]').click();page.locator('#start').click();assert '先輸入' in page.locator('#feedback').inner_text()
        page.locator('#prediction').fill('2.72');page.locator('#start').click();page.wait_for_function("document.querySelector('#records').rows.length===1");assert abs(float(page.locator('#records tr td').nth(4).inner_text())-16/(2*.3*9.81))<.001
        page.locator('#replay').click();page.wait_for_function("document.querySelector('#records').rows.length===2")
        page.locator('[data-mode=challenge]').click();page.locator('#seed').fill('42');page.locator('#start').click();page.wait_for_function("document.querySelector('#records').rows.length===3");assert '誤差' in page.locator('#feedback').inner_text()
        page.locator('[data-mode=free]').click();page.locator('#settings').click();page.locator('#rate').select_option('0.5');page.locator('#close').click();page.locator('#start').click();page.locator('#pause').click();before=page.locator('#time').inner_text();page.wait_for_timeout(150);assert page.locator('#time').inner_text()==before;page.locator('#reset').click();assert page.locator('#time').inner_text()=='0.00'
        with page.expect_download() as download: page.locator('#export').click()
        with tempfile.TemporaryDirectory() as temp:
            f=Path(temp)/'data.csv';download.value.save_as(f);assert 'model_version' in f.read_text(encoding='utf-8-sig');assert len(f.read_text(encoding='utf-8-sig').splitlines())==4
        if not dom_only:
            page.reload();assert page.locator('#records tr').count()==3
        page.on('dialog',lambda d:d.accept());page.locator('#clear').click();assert page.locator('#records tr').count()==0
        assert not errors, errors;assert not network,network;assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        print(f'PASS Chromium {width}×{height}: research, replay, challenge, pause, reset, CSV, clear, console, width; '+('DOM only (mock storage; no reload)' if dom_only else 'HTTP, real storage/reload, no external requests'))
        ctx.close()
    browser.close()

server.shutdown()
