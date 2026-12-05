'use strict';
// Shared visual/network priority policy. Never changes physics/collision windows.
const SDSpatial=(()=>{
 function motion(car,seconds=4,cap=180){let vx=Number(car.vx)||0,vz=Number(car.vz)||0,s=Math.hypot(vx,vz),d=Math.min(cap,s*seconds);return {x:car.x+(s?vx/s*d:0),z:car.z+(s?vz/s*d:0),speed:s}}
 function dist(t,x,z){return Math.hypot(Math.max(t.minX-x,0,x-t.maxX),Math.max(t.minZ-z,0,z-t.maxZ))}
 function rank(t,car,ahead){let d=dist(t,car.x,car.z),f=dist(t,ahead.x,ahead.z);return Math.min(d,f*.85+35)}
 function photoPixels(t,d,old=0){let n=t.pixels;if(d<(old===n?125:95))return n;if(d<(old>=Math.min(256,n)?245:205))return Math.min(256,n);return Math.min(128,n)}
 function photoBudget(profile){return (profile.cells<=4?12:profile.cells<=6?24:40)*1024**2}
 function photoPlan(index,m,car,profile,cache,blocked=new Set){let a=motion(car,4,160),r=profile.cells<=4?225:320,limit=profile.cells<=4?16:profile.cells<=6?24:32,budget=photoBudget(profile),s=m.cellSize,x0=-m.cols*m.size/2,z0=-m.rows*m.size/2,found=[];for(let j=Math.max(0,Math.floor((Math.min(car.z,a.z)-r-z0)/s));j<=Math.min(m.rows*5-1,Math.floor((Math.max(car.z,a.z)+r-z0)/s));j++)for(let i=Math.max(0,Math.floor((Math.min(car.x,a.x)-r-x0)/s));i<=Math.min(m.cols*5-1,Math.floor((Math.max(car.x,a.x)+r-x0)/s));i++){let t=index.get(i+'_'+j);if(!t||blocked.has(t.key))continue;let d=dist(t,car.x,car.z),f=dist(t,a.x,a.z);if(d>r&&f>r)continue;let score=rank(t,car,a)-(cache.has(t.key)?12:0),pixels=photoPixels(t,d,cache.get(t.key)?.lod);found.push({t,score,pixels})}found.sort((a,b)=>a.score-b.score);let out=[],bytes=0;for(let o of found){let b=o.pixels**2*4*4/3;if(out.length>=limit||bytes+b>budget)continue;out.push(o);bytes+=b}return out}
 return {motion,dist,rank,photoPixels,photoPlan,photoBudget};
})();
