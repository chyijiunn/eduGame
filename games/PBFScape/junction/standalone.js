/* Standalone host adapter. No driving engine, streaming, Rapier or city textures loaded. */
var rawMap=null,car=null,paused=false;
function clearInput(){}
function roadGraph(){return window.cruxPayload.graph}
function aiDeck(){return car.deck}
function groundHeight(s,x,z){return SDElevation.height(s.elevation,x,z)}
function roadY(s,r,x,z){const p=r.verticalProfile;if(!p?.length)return groundHeight(s,x,z);const dx=r.b.x-r.a.x,dz=r.b.z-r.a.z,t=Math.max(0,Math.min(1,((x-r.a.x)*dx+(z-r.a.z)*dz)/(dx*dx+dz*dz||1)));let i=1;while(i<p.length-1&&p[i].t<t)i++;if(p.length===1)return p[0].y;return p[i-1].y+(p[i].y-p[i-1].y)*Math.max(0,Math.min(1,(t-p[i-1].t)/(p[i].t-p[i-1].t||1)))}
window.cruxReturn=()=>location.replace(new URL('index.html',document.baseURI).href);
window.startCruxStandalone=async function(payload){const status=document.getElementById('crux-start');try{let q=payload||await CruxTransfer.read('scene');if(q?.schema!==1||!q.source?.roads?.length||!(q.graph?.nodes instanceof Map))throw Error('找不到有效的路口交接；請由 PBFScape 駕駛頁進入。');window.cruxPayload=q;rawMap=q.raw;car=q.vehicle;window.driveLab={get scene(){return q.source},get state(){return car},pause(v){paused=v}};let script=document.createElement('script');script.src='junction/bridge.js?v='+PBFCruxVersion.build;await new Promise((resolve,reject)=>{script.onload=resolve;script.onerror=()=>reject(Error('工作區模組載入失敗'));document.head.append(script)});window.PBFCruxFlow.open();status.hidden=true}catch(e){status.firstChild.textContent=e.message+' ';console.error(e)}};
if(!window.__CRUX_TEST__)startCruxStandalone();
