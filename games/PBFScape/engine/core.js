'use strict';
const $=id=>document.getElementById(id), clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), mix=(a,b,t)=>a+(b-a)*t, rad=Math.PI/180, TAU=Math.PI*2, DT=1/120, G=9.81;
const v=(x=0,y=0,z=0)=>({x,y,z}), add=(a,b)=>v(a.x+b.x,a.y+b.y,a.z+b.z), sub=(a,b)=>v(a.x-b.x,a.y-b.y,a.z-b.z), mul=(a,s)=>v(a.x*s,a.y*s,a.z*s), dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z, cross=(a,b)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x), norm=a=>mul(a,1/(Math.hypot(a.x,a.y,a.z)||1));
