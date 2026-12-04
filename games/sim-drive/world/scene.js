'use strict';
// Scene data: independent of rendering and vehicle physics. x east, z north, y up; SI.
const box=(x,z,w,d,h,color='#a8a4a0',y=0)=>({x,z,w,d,h,y,color});const patch=(x,z,w,d,mu,name,color)=>({x,z,w,d,mu,name,color});
const test={kind:'test',name:'物理測試場',bounds:{minX:-110,maxX:110,minZ:-120,maxZ:120},spawn:{x:-22,z:-90,yaw:0},roads:[],buildings:[],boxes:[],patches:[],ramps:[]};
test.patches.push(patch(0,0,180,205,1,'柏油','#454e54'),patch(57,-50,36,62,.6,'草地','#657a4d'),patch(57,22,36,62,.44,'砂石','#a69a77'),patch(-64,36,28,62,.72,'水泥','#929b9c'));
for(let i=0;i<4;i++)test.boxes.push(box(-45+i*9,92,5,1.2,1.0,'#d7a657'));test.boxes.push(box(0,0,4,36,.18,'#b4b4aa'),box(-82,0,1,200,.8,'#a9b1b3'),box(82,0,1,200,.8,'#a9b1b3'),box(0,103,164,1,.8,'#a9b1b3'),box(0,-103,164,1,.8,'#a9b1b3'));
test.ramps.push({x:-62,z:-40,w:13,d:34,h:2.6});
let scene=test, city=null, rawMap=null;
const inside=(x,z,p)=>Math.abs(x-p.x)<=p.w/2&&Math.abs(z-p.z)<=p.d/2;
function segDist(x,z,a,b){let dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);return Math.hypot(x-a.x-t*dx,z-a.z-t*dz)}
function pointPoly(x,z,pts){let hit=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){let a=pts[i],b=pts[j];if((a.z>z)!=(b.z>z)&&x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)hit=!hit}return hit}
function terrain(x,z,tireMultiplier=cfg.mu,checkMarks=true,ceiling=Infinity,groundOnly=true){let h=scene.elevation?groundHeight(scene,x,z):0,mu=scene.kind==='city'?.69:.62,name=scene.kind==='city'?'路外（推估）':'草地';if(scene.kind==='test'){for(const p of scene.patches)if(inside(x,z,p)){mu=p.mu;name=p.name}for(const r of scene.ramps)if(inside(x,z,r)){let t=(z-r.z+r.d/2)/r.d;h=Math.max(h,r.h*(1-Math.abs(t*2-1)));mu=.85;name='斜坡'}for(const b of scene.boxes)if(b.h<=.25&&inside(x,z,b)){h=Math.max(h,b.h);mu=.85;name='路緣'}}else{let support=verticalSupport(scene,x,z,ceiling,groundOnly);h=support.h;let r=support.road;if(r){mu=r.mu;name=(r.level>0?'高架 · ':r.level<0?'地下 · ':'')+(r.surface||'道路')}else for(const w of scene.wgrid?.get(`${Math.floor(x/32)},${Math.floor(z/32)}`)||[]){if(segDist(x,z,w.a,w.b)<=w.width/2){h+=w.h;mu=.78;name='人行道（推估）';break}}}let water=waterAt(scene,x,z);if(water&&water.level-h>.04&&(!Number.isFinite(ceiling)||ceiling>=water.bed-.2)&&!name.startsWith("地下")){mu=Math.min(mu,.22);name="水下／濕河床（推估）"}return {h,mu:mu*tireMultiplier*weatherFactor(name,x,z,checkMarks),name}}
function currentRoad(x,z){return verticalSupport(scene,x,z,playerWheelCeiling()).road}
function nearbyRoads(x,z){return scene.grid?.get(`${Math.floor(x/32)},${Math.floor(z/32)}`)||[]}
function gridAdd(grid,obj,minX,maxX,minZ,maxZ){for(let i=Math.floor(minX/32);i<=Math.floor(maxX/32);i++)for(let j=Math.floor(minZ/32);j<=Math.floor(maxZ/32);j++){let k=i+','+j;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(obj)}}
