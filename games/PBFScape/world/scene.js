'use strict';
// Scene data: independent of rendering and vehicle physics. x east, z north, y up; SI.
const box=(x,z,w,d,h,color='#a8a4a0',y=0)=>({x,z,w,d,h,y,color});
let scene={kind:'city',name:'等待圖資',empty:true,bounds:{minX:-5,maxX:5,minZ:-5,maxZ:5},spawn:{x:0,z:0,yaw:0},roads:[],buildings:[],walks:[],areas:[],grid:new Map,bgrid:new Map}, city=null, rawMap=null;
function segDist(x,z,a,b){let dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);return Math.hypot(x-a.x-t*dx,z-a.z-t*dz)}
function pointPoly(x,z,pts){let hit=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){let a=pts[i],b=pts[j];if((a.z>z)!=(b.z>z)&&x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)hit=!hit}return hit}
function terrain(x,z,tireMultiplier=cfg.mu,checkMarks=true,ceiling=Infinity,groundOnly=true){let h=scene.elevation?groundHeight(scene,x,z):0,mu=.69,name='路外（推估）';let support=verticalSupport(scene,x,z,ceiling,groundOnly);h=support.h;let r=support.road;if(r){mu=r.mu;name=(r.level>0?'高架 · ':r.level<0?'地下 · ':'')+(r.surface||'道路')}else for(const w of scene.wgrid?.get(`${Math.floor(x/32)},${Math.floor(z/32)}`)||[]){if(segDist(x,z,w.a,w.b)<=w.width/2){h+=w.h;mu=.78;name='人行道（推估）';break}}let water=waterAt(scene,x,z);if(water&&water.level-h>.04&&(!Number.isFinite(ceiling)||ceiling>=water.bed-.2)&&!name.startsWith("地下")){mu=Math.min(mu,.22);name="水下／濕河床（推估）"}return {h,mu:mu*tireMultiplier*weatherFactor(name,x,z,checkMarks),name}}
function currentRoad(x,z){return verticalSupport(scene,x,z,playerWheelCeiling()).road}
function nearbyRoads(x,z){return scene.grid?.get(`${Math.floor(x/32)},${Math.floor(z/32)}`)||[]}
function gridAdd(grid,obj,minX,maxX,minZ,maxZ){for(let i=Math.floor(minX/32);i<=Math.floor(maxX/32);i++)for(let j=Math.floor(minZ/32);j<=Math.floor(maxZ/32);j++){let k=i+','+j;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(obj)}}
