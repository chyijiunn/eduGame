'use strict';
function groundHeight(s,x,z){return SDElevation.height(s?.elevation,x,z)}
function attachElevation(s,g){if(!g){prepareWater(s);prepareVerticalRoads(s);preparePiers(s);return s;}SDElevation.validate(g);if(!SDElevation.matches(g,s.origin,s.bounds))throw Error('高程網格與城市座標或範圍不符');s.elevation=g;prepareWater(s);prepareVerticalRoads(s);preparePiers(s);return s}
// Foundation and roof share a horizontal datum; sample each edge at exact terrain triangle crossings.
const buildingGroundCache=new WeakMap();
function terrainEdge(s,a,b){
 const g=s.elevation;if(!g)return [{x:a.x,z:a.z,y:0},{x:b.x,z:b.z,y:0}];
 const q=g.bounds,dx=(q.maxX-q.minX)/(g.nx-1),dz=(q.maxZ-q.minZ)/(g.nz-1),ts=[0,1],vx=b.x-a.x,vz=b.z-a.z;
 const cut=(start,delta,lo,step,n)=>{if(Math.abs(delta)<1e-10)return;let u=(Math.min(start,start+delta)-lo)/step,w=(Math.max(start,start+delta)-lo)/step;for(let i=Math.max(0,Math.ceil(u));i<=Math.min(n-1,Math.floor(w));i++){let t=(lo+i*step-start)/delta;if(t>1e-9&&t<1-1e-9)ts.push(t)}};
 cut(a.x,vx,q.minX,dx,g.nx);cut(a.z,vz,q.minZ,dz,g.nz);ts.sort((x,y)=>x-y);let sorted=ts.filter((t,i)=>!i||t-ts[i-1]>1e-9),more=[];
 const uv=t=>[clamp((a.x+vx*t-q.minX)/dx,0,g.nx-1),clamp((a.z+vz*t-q.minZ)/dz,0,g.nz-1)];
 for(let i=1;i<sorted.length;i++){let l=sorted[i-1],r=sorted[i],m=uv((l+r)/2),ix=Math.min(g.nx-2,Math.floor(m[0])),iz=Math.min(g.nz-2,Math.floor(m[1])),p=uv(l),v=uv(r),f=p[0]+p[1]-ix-iz-1,h=v[0]+v[1]-ix-iz-1;if(f*h< -1e-16)more.push(l+(r-l)*f/(f-h))}
 return sorted.concat(more).sort((a,b)=>a-b).map(t=>{let x=a.x+vx*t,z=a.z+vz*t;return {x,z,y:groundHeight(s,x,z)}})
}
function buildingGround(s,b){let old=buildingGroundCache.get(b);if(old&&old.grid===s.elevation)return old;let edges=b.pts.map((p,i)=>terrainEdge(s,p,b.pts[(i+1)%b.pts.length])),base=0;if(s.elevation){base=-Infinity;for(const edge of edges)for(const p of edge)base=Math.max(base,p.y)}let result={grid:s.elevation,edges,base,roof:base+b.h};buildingGroundCache.set(b,result);return result}
function drawBuildingFoundation(b,g){for(const edge of g.edges)for(let i=1;i<edge.length;i++){let a=edge[i-1],c=edge[i];if(g.base-Math.min(a.y,c.y)<.015)continue;face([v(a.x,a.y-.08,a.z),v(c.x,c.y-.08,c.z),v(c.x,g.base,c.z),v(a.x,g.base,a.z)],shadeColor(b.color,.72))}}
let terrainDrawOffset=null;
function drawElevationGround(s){let g=s.elevation,b=s.bounds,range=210;for(let c of SDElevation.cells(g,{minX:Math.max(b.minX,car.x-range),maxX:Math.min(b.maxX,car.x+range),minZ:Math.max(b.minZ,car.z-range),maxZ:Math.min(b.maxZ,car.z+range)})){let [a,d,e,f]=SDElevation.vertices(g,c).map(p=>v(p[0],p[1]-.025,p[2]));for(let tri of [[a,e,d],[d,e,f]])for(let sub of waterTriangle(s,tri))for(let poly of terrainPolygons(s,sub))face(poly,'#89938a',-5)}}
function elevationLabel(s){let g=s?.elevation;if(!g)return '平面地形 · 未取得高程';let b=g.bounds;return `${g.source} · 網格 ${((b.maxX-b.minX)/(g.nx-1)).toFixed(1)} m × ${((b.maxZ-b.minZ)/(g.nz-1)).toFixed(1)} m · 非測量精度`}
function updateElevationUI(){if(!$('elevationStatus'))return;let s=scene;const el=$('elevationStatus');el.textContent=elevationLabel(s);$('fetchElevation').disabled=s.kind!=='city'||!!s.streaming||!!elevationJob||!!activeMap;$('fetchElevation').hidden=!!s.elevation||!!s.streaming||s.kind!=='city';$('cancelElevation').hidden=!elevationJob;$('elevationCredit').hidden=!s.elevation;$('elevationCredit').textContent=s.elevation?(/mapzen|tilezen/i.test(s.elevation.source||'')?'Terrain: Mapzen / Tilezen':s.elevation.source):'';$('elevationCredit').title=s.elevation?.attribution||'';}
let elevationJob=null;
async function fetchCityElevation(){if(activeMap||elevationJob||scene.kind!=='city'||scene.streaming)return;if(!confirm('下載目前城市的高程資料？成功後車輛將回到起點。'))return;let s=scene,d=rawMap,req=activeMapRequest,job=new AbortController;elevationJob=job;updateElevationUI();let timer=setTimeout(()=>job.abort(),120000);try{let g=await SDElevation.fetchGrid(s.origin,s.bounds,{signal:job.signal,progress:(a,b)=>{$('elevationStatus').textContent=`高程下載 ${a}/${b}`}});if(scene!==s||rawMap!==d||job.signal.aborted)throw Error('場景已切換或取消');attachElevation(s,g);d.simDriveElevation=g;setScene(s);await rememberMap(d,req,'OSM + elevation');$('elevationStatus').textContent=elevationLabel(s)}catch(e){$('elevationStatus').textContent='高程未載入：'+e.message+'；保留原地圖'}finally{clearTimeout(timer);elevationJob=null;$('fetchElevation').disabled=scene.kind!=='city'||!!scene.streaming;$('cancelElevation').hidden=true}}
$('fetchElevation').onclick=fetchCityElevation;$('cancelElevation').onclick=()=>elevationJob?.abort();
