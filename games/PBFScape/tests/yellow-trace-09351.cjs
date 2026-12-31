'use strict';
// From the candidate root, run node tests/yellow-trace-09351.cjs
// Set PBF_YELLOW_ROOT=../v9 to run the same fixture on the frozen 0.935 root.
const assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(process.env.PBF_YELLOW_ROOT||path.join(__dirname,'..'));
const {S,cross}=require(path.join(root,'tests/signal-fixture-09335.cjs'));
const point=(x,z)=>({x,y:0,z});
const line=40,end=58,eps=1e-7;
// An unobstructed through lane, one conflicting signal, no random arrivals.
// A tick of real green motion lets the normal reservation logic run before the switch.
function change(front,{stripe=false,speed=2,target=speed}={}){
 const signalGroups=['A','B'].map(id=>({id,nodeId:'n',enabled:true,movementIds:[id.toLowerCase()]}));
 const crosswalks=stripe?[{id:'x',geometry:[point(-5,39),point(5,39)],markingWidth:2.5}]:[];
 const j={entryPoints:[],exitPoints:[],lanes:[],movements:[],pedestrianEntries:[],pedestrianExits:[],pedestrianLinks:[],signalGroups,crosswalks};
 const s=S.create(j,{signalMode:'manual',seed:417});
 s.step(Math.round(6/S.DT));
 const route={path:S.path([point(0,0),point(0,130)]),zones:[{nodeId:'n',movementId:'a',start:43,end,stop:line}],exitId:'out'};
 const [width,length,height]=S.sizes.car,progress=front-length/2-speed*S.DT;
 const a={id:1,type:'car',metric:'vehicle',width,length,height,target,route,progress,speed,wait:0,pose:S.pose(route.path,progress)};
 const bumper=()=>a.pose.z+length/2;
 const color=i=>s.movementState(signalGroups[i],signalGroups[i].movementIds[0]);
 s.agents.push(a);
 s.step(1);
 assert.equal(color(0),'green');
 assert.ok(Math.abs(bumper()-front)<eps,`setup bumper at ${bumper()}, expected ${front}`);
 assert.ok(s.requestSignal('n','B'));
 s.step(1);
 assert.equal(color(0),'yellow');
 return {s,a,bumper,color};
}

module.exports={S,cross,line,end,eps,change};
if(require.main===module){
 require(path.join(root,'junction/version.js'));
 const sha=require('node:crypto').createHash('sha256').update(
   require('node:fs').readFileSync(path.join(root,'junction/simulation.js'))).digest('hex');
 const round=x=>+x.toFixed(5);
 const trials=[24,16,.02,-.02].map(distance=>{
   const speed=distance>1?10:2;
   const {s,a,color,bumper}=change(line-distance,{speed});
   const samples=[[0,'green',speed,distance]];
   let brake=null,halt=null;
   for(let k=1;k<=Math.round(6/S.DT);k++){
     if(k>1)s.step(1);
     const time=round(k*S.DT);
     if(brake===null&&a.speed<speed-eps)brake=time;
     if(halt===null&&a.speed===0)halt=time;
     if(time<=2||k%5===0)samples.push([time,color(0),round(a.speed),round(line-bumper())]);
   }
   return {initialDistanceM:distance,initialSpeedMps:speed,firstSlowerSampleS:brake,firstRestSampleS:halt,samples};
 });
 console.log(JSON.stringify({schema:'CruxFlow-yellow/1',version:global.PBFCruxVersion.version,node:process.version,
   simulationSHA256:sha,seed:417,simStepS:S.DT,stopLineM:line,
   note:'Single car. t=0 is the final green state. First yellow integration ends at t=0.1. Positive distance is upstream. Null means not observed by 6 s.',
   columns:['seconds','signal','speed_m_s','bumper_to_line_m'],trials},null,2));
}
