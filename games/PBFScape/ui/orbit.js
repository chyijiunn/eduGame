'use strict';
// Camera-only control. Yaw is relative to the vehicle; target follows its position.
const orbitCamera={active:false,yaw:0,pitch:0,distance:0};
function resetOrbit(){orbitCamera.active=false;orbitCamera.yaw=0;orbitCamera.pitch=0;orbitCamera.distance=0;camPos=null}
function orbitDefaults(p,mode){if(mode===2)return {distance:Math.hypot(10,28),pitch:Math.atan2(28,10)};let back=p.human?(p.bike?4.5:3.5):8.6*p.length/4.18;let high=3.65+Math.max(0,p.cabinHeight-.52)-.6;return {distance:Math.hypot(back,high),pitch:Math.atan2(high,back)}}
function beginOrbit(){if(!orbitCamera.active){let d=orbitDefaults(profile,cameraMode);Object.assign(orbitCamera,{active:true,yaw:0,pitch:d.pitch,distance:d.distance})}}
function orbitPose(c,p,mode){const a=orbitCamera,theta=c.yaw+a.yaw,center=v(c.x,c.y+(p.human?.38:.6),c.z),r=a.distance*Math.cos(a.pitch);return {target:center,desired:v(center.x-Math.sin(theta)*r,center.y+a.distance*Math.sin(a.pitch),center.z-Math.cos(theta)*r)}}
function orbitRotate(dx,dy){beginOrbit();orbitCamera.yaw=(orbitCamera.yaw-dx*.008)%(Math.PI*2);orbitCamera.pitch=clamp(orbitCamera.pitch+dy*.006,Math.PI/30,Math.PI*.475)}
function orbitZoom(factor){beginOrbit();let d=orbitDefaults(profile,cameraMode).distance;orbitCamera.distance=clamp(orbitCamera.distance*factor,Math.max(1.8,d*.28),Math.min(100,d*4))}
(()=>{const el=$('view'), points=new Map();let pinch=0;const allowed=()=>!paused&&(cameraMode===0||cameraMode===2);const span=()=>{let a=[...points.values()];return a.length===2?Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y):0};const stop=()=>{for(const id of points.keys())try{if(el.hasPointerCapture(id))el.releasePointerCapture(id)}catch{}points.clear();pinch=0;el.classList.remove('orbit-dragging')};
el.addEventListener('pointerdown',e=>{if(!allowed()||(e.pointerType==='mouse'&&e.button!==0)||points.size>=2)return;e.preventDefault();el.focus({preventScroll:true});points.set(e.pointerId,{x:e.clientX,y:e.clientY});el.setPointerCapture(e.pointerId);pinch=span();el.classList.add('orbit-dragging')});
el.addEventListener('pointermove',e=>{let old=points.get(e.pointerId);if(!old)return;if(!allowed()){stop();return}e.preventDefault();let dx=e.clientX-old.x,dy=e.clientY-old.y;points.set(e.pointerId,{x:e.clientX,y:e.clientY});if(points.size===2){let next=span();if(pinch>4&&next>4)orbitZoom(pinch/next);pinch=next}else if(dx||dy)orbitRotate(dx,dy)});
function up(e){points.delete(e.pointerId);pinch=span();if(!points.size)el.classList.remove('orbit-dragging')}
for(let type of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(type,up);
el.addEventListener('wheel',e=>{if(!allowed())return;e.preventDefault();let delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?el.clientHeight:1);orbitZoom(Math.exp(clamp(delta,-250,250)*.0018))},{passive:false});
el.addEventListener('dblclick',e=>{if(allowed()){e.preventDefault();resetOrbit()}});$('orbitReset').onclick=()=>{stop();resetOrbit()};$('settings').addEventListener('click',stop);$('camera').addEventListener('click',stop);$('cameraSelect').addEventListener('change',stop);window.addEventListener('blur',stop);document.addEventListener('visibilitychange',stop);
})();
