 'use strict';
let mapCatalog=[];
const catalogURL=(()=>{try{return new URL('maps/catalog.json',document.baseURI)}catch{return null}})();
function packageURL(path){
 if(typeof path!=='string'||!/^([a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.json$/.test(path))throw Error('無效的圖資路徑');
 return new URL(path,catalogURL);
}
async function fetchPackageJSON(url,signal){const res=await fetch(url,{signal,cache:'no-cache'});if(!res.ok)throw Error('HTTP '+res.status+' · '+url.pathname);return res.json()}
async function loadCatalog(){
 if(location.protocol==='file:'){$('catalogStatus').textContent='本機 file:// 不支援靜態圖資請求；請使用本機 HTTP 或 GitHub Pages，或直接匯入 JSON。';return}
 try{let controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);let data;try{data=await fetchPackageJSON(catalogURL,controller.signal)}finally{clearTimeout(timer)}if(data.schema!==1||!Array.isArray(data.maps))throw Error('catalog 格式錯誤');
  mapCatalog=data.maps.filter(e=>typeof e.id==='string'&&typeof e.name==='string'&&(typeof e.manifest==='string'||typeof e.file==='string'||Array.isArray(e.parts)));
  $('packagedMap').replaceChildren();for(const e of mapCatalog){let opt=document.createElement('option');opt.value=e.id;opt.textContent=e.name;$('packagedMap').append(opt)}
  $('loadPackaged').disabled=!mapCatalog.length||!!activeMap;$('catalogStatus').textContent=mapCatalog.length?'從網站直接載入，不使用 Overpass。可選分區測試場或自備城市。':'尚無預載城市。';
 }catch(e){$('catalogStatus').textContent='無法讀取城市目錄：'+e.message+'。仍可使用原有匯入／Overpass。'}
}
async function loadPackaged(){
 if(activeMap)return;let entry=mapCatalog.find(e=>e.id===$('packagedMap').value);if(!entry)return;
 const job={controller:new AbortController(),cancelled:false,started:Date.now()};activeMap=job;
 const controls=['fetchMap','refreshMap','importMap','clearCache','loadPackaged'];controls.forEach(id=>$(id).disabled=true);
 let timer=setTimeout(()=>job.controller.abort('timeout'),60000),tick;try{
 $('mapProgress').hidden=false;$('loadingMapHud').hidden=false;
 const update=()=>{$('mapElapsed').textContent=' 已等待 '+Math.floor((Date.now()-job.started)/1000)+' / 60 秒';$('loadingMapHud').textContent='載入預載城市中'};update();tick=setInterval(update,250);
 $('mapmsg').textContent='正在讀取網站預載圖資（非 Overpass）…';
 if(entry.manifest){let url=packageURL(entry.manifest),manifest=await fetchPackageJSON(url,job.controller.signal);await startStreaming(manifest,url,null,job.controller.signal);return}let data;if(entry.file)data=await fetchPackageJSON(packageURL(entry.file),job.controller.signal);else{if(!entry.parts.length||entry.parts.length>16)throw Error('分件數量無效');let parts=await Promise.all(entry.parts.map(p=>fetchPackageJSON(packageURL(p),job.controller.signal)));if(parts.some(p=>!Array.isArray(p.elements)||p.remark))throw Error('分件不完整');let seen=new Map;for(const part of parts)for(const e of part.elements){let k=e.type+':'+e.id;if(seen.has(k)&&JSON.stringify(seen.get(k))!==JSON.stringify(e))throw Error('分件內存在衝突的 OSM ID：'+k);seen.set(k,e)}data={elements:[...seen.values()]};}
 if(job.controller.signal.aborted||job.cancelled)throw Error('已取消');if(data.remark)throw Error('圖資包含未完成查詢訊息');
 data={...data,simDrivePackage:{id:entry.id,name:entry.name,source:'OSM',version:entry.version||'未指定'}};
 acceptMap(data);await rememberMap(data,null,'網站預載 '+entry.id);$('mapmsg').textContent+='\n來源：網站預載圖資 · '+entry.name+'（未使用 Overpass）';
 }catch(e){$('mapmsg').textContent=job.cancelled?'已取消，原場景保持不變。':'預載圖資失敗：'+e.message+'。若尚未放入圖資，請先從原版匯出 osm.json，放入 maps/tainan/，或直接匯入。原場景保持不變。';$('catalogStatus').textContent=$('mapmsg').textContent}
 finally{clearTimeout(timer);clearInterval(tick);$('mapProgress').hidden=true;$('loadingMapHud').hidden=true;activeMap=null;controls.forEach(id=>$(id).disabled=false);$('loadPackaged').disabled=!mapCatalog.length}
}
$('loadPackaged').onclick=loadPackaged;
