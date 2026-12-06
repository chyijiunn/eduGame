'use strict';
// Visual-only camera obstruction. Broad phase uses the existing 32 m building grid.
const SDOcclusion=(()=>{
 const control=$('occlusionMode'),key='pbfscape-camera-occlusion';let mode='auto', fades=new Map(), owner=null, fraction=1;
 try{let x=localStorage.getItem(key);if(['auto','avoid','fade','off'].includes(x))mode=x}catch{}control.value=mode;
 control.addEventListener('change',()=>{mode=control.value;fraction=1;fades.clear();try{localStorage.setItem(key,mode)}catch{}});
 const enabled=()=>!scene.empty&&(cameraMode===0||cameraMode===2)&&mode!=='off';
 function center(){return v(car.x,car.y+.6,car.z)}
 function candidates(a,b){let out=new Set(),g=scene.bgrid;if(!g?.size)return scene.buildings||[];for(let i=Math.floor(Math.min(a.x,b.x)/32);i<=Math.floor(Math.max(a.x,b.x)/32);i++)for(let j=Math.floor(Math.min(a.z,b.z)/32);j<=Math.floor(Math.max(a.z,b.z)/32);j++)for(let o of g.get(i+','+j)||[])out.add(o);return out}
 function hit(a,b,o){let g=buildingGround(scene,o),lo=0,hi=1,dy=b.y-a.y;if(Math.abs(dy)<1e-8){if(a.y<g.base||a.y>g.roof)return null}else{let t=(g.base-a.y)/dy,u=(g.roof-a.y)/dy;lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u));if(lo>hi)return null}let dx=b.x-a.x,dz=b.z-a.z,ts=[lo,hi];for(let i=0;i<o.pts.length;i++){let p=o.pts[i],q=o.pts[(i+1)%o.pts.length],ex=q.x-p.x,ez=q.z-p.z,det=dx*ez-dz*ex;if(Math.abs(det)<1e-9)continue;let px=p.x-a.x,pz=p.z-a.z,t=(px*ez-pz*ex)/det,u=(px*dz-pz*dx)/det;if(t>lo&&t<hi&&u>=0&&u<=1)ts.push(t)}ts.sort((x,y)=>x-y);for(let i=1;i<ts.length;i++){let t=(ts[i-1]+ts[i])/2;if(pointPoly(a.x+dx*t,a.z+dz*t,o.pts))return ts[i-1]}return null}
 function hits(a,b){let result=[];for(let o of candidates(a,b)){let t=hit(a,b,o);if(t!==null)result.push([o,t])}return result}
 function adjust(desired,dt){if(owner!==scene){owner=scene;fades.clear();fraction=1}if(!enabled()||mode==='fade'){fraction=1;return desired}let a=center(),dist=Math.hypot(desired.x-a.x,desired.y-a.y,desired.z-a.z),target=1;for(let [,t] of hits(a,desired))target=Math.min(target,Math.max(mode==='auto'?.38:.12,t-.35/Math.max(dist,1)));fraction+= (target-fraction)*(1-Math.exp(-Math.max(0,dt)*(target<fraction?18:5)));return add(a,mul(sub(desired,a),fraction))}
 function update(pos,dt){if(!enabled()||mode==='avoid'){fades.clear();return}let blocked=new Set(hits(center(),pos).map(x=>x[0]));for(let b of blocked)if(!fades.has(b))fades.set(b,1);for(let [b,a] of fades){let target=blocked.has(b)?.2:1,n=a+(target-a)*(1-Math.exp(-Math.max(0,dt)*10));if(n>.995&&!blocked.has(b))fades.delete(b);else fades.set(b,n)}}
 function mark(b,start){let a=fades.get(b);if(a===undefined)return;for(let i=start;i<faces.length;i++)faces[i].occlusionAlpha=a}
 return {adjust,update,mark,hit,get mode(){return mode}};
})();
