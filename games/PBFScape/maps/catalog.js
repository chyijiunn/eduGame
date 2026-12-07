 'use strict';
let mapCatalog=[];
async function refreshLocalCities(){mapCatalog=mapCatalog.filter(e=>!e.local);try{for(let m of await SDLocalCities.list())mapCatalog.push({id:"local:"+m.id,name:m.name+"（本機）",local:m})}catch(e){$("catalogStatus").textContent="本機城市目錄無法讀取："+e.message}const sel=$("packagedMap"),value=sel.value;sel.replaceChildren();for(let e of mapCatalog){let opt=document.createElement("option");opt.value=e.id;opt.textContent=e.name.toUpperCase();sel.append(opt)}if(mapCatalog.some(e=>e.id===value))sel.value=value;$("loadPackaged").disabled=!mapCatalog.length;$("deleteCity").hidden=$("deleteCity").disabled=!mapCatalog.some(e=>e.local&&e.id===sel.value)}
$("packagedMap").addEventListener("change",()=>{$("deleteCity").hidden=$("deleteCity").disabled=!mapCatalog.some(e=>e.local&&e.id===$("packagedMap").value)});$("deleteCity").onclick=async()=>{let e=mapCatalog.find(e=>e.local&&e.id===$("packagedMap").value);if(!e||activeMap||!confirm("刪除本機城市 "+e.name+"？"))return;if(stream?.url==="local:"&&stream.manifest.id===e.local.id){if(scene===city){$("catalogStatus").textContent="請先載入其他城市。";return}stopStreaming();city=null;$("cityScene").disabled=true}try{await SDLocalCities.remove(e.local);await refreshLocalCities()}catch(err){$("catalogStatus").textContent=err.message}};
const catalogURL=(()=>{try{return new URL('maps/system-catalog.json',document.baseURI)}catch{return null}})();
function packageURL(path,base=catalogURL){
 if(typeof path!=='string'||!/^([a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.json$/.test(path))throw Error('無效的圖資路徑');
 return new URL(path,base);
}
async function fetchPackageJSON(url,signal){const res=await fetch(url,{signal,cache:'no-cache'});if(!res.ok)throw Error('HTTP '+res.status+' · '+url.pathname);return res.json()}
async function loadCatalog(){
 if(location.protocol==='file:'){$('catalogStatus').textContent='本機 file:// 不支援靜態圖資請求；請使用本機 HTTP 或 GitHub Pages，或直接匯入 ZIP / JSON。';await refreshLocalCities();return}
 try{let controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);let combined=new Map,errors=[];try{for(const relative of ['maps/system-catalog.json','maps/catalog.json','cities/catalog.json']){let base=new URL(relative,document.baseURI);try{let data=await fetchPackageJSON(base,controller.signal);if(data.schema!==1||!Array.isArray(data.maps))throw Error('catalog 格式錯誤');for(const e of data.maps)if(typeof e.id==='string'&&typeof e.name==='string'&&(typeof e.manifest==='string'||typeof e.file==='string'||Array.isArray(e.parts)))combined.set(e.id,{...e,base})}catch(e){if(relative==='maps/system-catalog.json'||!String(e.message).includes('HTTP 404'))errors.push(relative+': '+e.message)}}}finally{clearTimeout(timer)}mapCatalog=[...combined.values()].filter(e=>e.id!=='stream_demo');if(!mapCatalog.some(e=>e.id==='praha')){let base=new URL('cities/catalog.json',document.baseURI);try{let r=await fetchPackageJSON(new URL('praha/manifest.json',base));if(r.id==='praha')mapCatalog.push({id:r.id,name:r.name||'Praha',manifest:'praha/manifest.json',base})}catch{}}if(!mapCatalog.length&&errors.length)throw Error(errors.join('；'));
  $('packagedMap').replaceChildren();for(const e of mapCatalog){let opt=document.createElement('option');opt.value=e.id;opt.textContent=e.name.toUpperCase();$('packagedMap').append(opt)}
  $('loadPackaged').disabled=!mapCatalog.length||!!activeMap;$('catalogStatus').textContent=(mapCatalog.length?'從網站直接載入，不使用 Overpass。':'尚無預載城市。')+(errors.length?' 部分目錄無法讀取：'+errors.join('；'):'');
 }catch(e){$('catalogStatus').textContent='無法讀取城市目錄：'+e.message+'。仍可使用原有匯入／Overpass。'}
 await refreshLocalCities();
}
async function loadPackaged(){
 if(activeMap||elevationJob||gpsPending)return;let entry=mapCatalog.find(e=>e.id===$('packagedMap').value);if(!entry)return;
 const job={controller:new AbortController(),cancelled:false,started:Date.now()};activeMap=job;$('packagedMap').disabled=true;
 const controls=['fetchMap','refreshMap','importMap','clearCache','loadPackaged','fetchElevation','importStream'];controls.forEach(id=>$(id).disabled=true);
 let timer=setTimeout(()=>job.controller.abort('timeout'),60000),tick;try{
 $('mapProgress').hidden=false;$('cancelMap').hidden=false;$('loadingMapHud').hidden=false;
 const update=()=>{$('mapElapsed').textContent=' 已等待 '+Math.floor((Date.now()-job.started)/1000)+' / 60 秒';$('loadingMapHud').textContent='載入預載城市中'};update();tick=setInterval(update,250);
 $('catalogStatus').textContent='正在載入城市…';$('mapmsg').textContent='';
 if(entry.local){await startStreaming(entry.local,"local:",null,job.controller.signal);return}if(entry.manifest){let url=packageURL(entry.manifest,entry.base),manifest=await fetchPackageJSON(url,job.controller.signal);await startStreaming(manifest,url,null,job.controller.signal);return}let data;if(entry.file)data=await fetchPackageJSON(packageURL(entry.file,entry.base),job.controller.signal);else{if(!entry.parts.length||entry.parts.length>16)throw Error('分件數量無效');let parts=await Promise.all(entry.parts.map(p=>fetchPackageJSON(packageURL(p,entry.base),job.controller.signal)));if(parts.some(p=>!Array.isArray(p.elements)||p.remark))throw Error('分件不完整');let seen=new Map;for(const part of parts)for(const e of part.elements){let k=e.type+':'+e.id;if(seen.has(k)&&JSON.stringify(seen.get(k))!==JSON.stringify(e))throw Error('分件內存在衝突的 OSM ID：'+k);seen.set(k,e)}data={elements:[...seen.values()]};}
 if(job.controller.signal.aborted||job.cancelled)throw Error('已取消');if(data.remark)throw Error('圖資包含未完成查詢訊息');
 data={...data,simDrivePackage:{id:entry.id,name:entry.name,source:'OSM',version:entry.version||'未指定'}};
 clearTimeout(timer);clearInterval(tick);let result=await prepareCityElevation(data,job);if(job.cancelled||job.controller.signal.aborted)throw Error('已取消');acceptMap(data,result.built);activeMapRequest=null;await rememberMap(data,null,'網站預載 '+entry.id);showElevationWarning(result.warning);$('catalogStatus').textContent='城市已載入'+(result.warning?' · '+result.warning:'');$('mapmsg').textContent='';
 }catch(e){$('packagedMap').selectedIndex=-1;$('catalogStatus').textContent=job.cancelled?'已取消，原場景保持不變。':'城市載入失敗：'+e.message+'。原場景保持不變。';$('mapmsg').textContent=''}
 finally{clearTimeout(timer);clearInterval(tick);$('mapProgress').hidden=true;$('cancelMap').hidden=true;$('loadingMapHud').hidden=true;activeMap=null;$('packagedMap').disabled=!mapCatalog.length;controls.forEach(id=>$(id).disabled=false);$('loadPackaged').disabled=!mapCatalog.length;let warning=$('elevationStatus').textContent;updateElevationUI();if(warning.startsWith('高程未取得'))$('elevationStatus').textContent=warning}
}
$('loadPackaged').onclick=loadPackaged;
$('packagedMap').addEventListener('change',()=>{if(!activeMap&&!elevationJob)loadPackaged()});
