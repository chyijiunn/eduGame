// Diagnostic only. Measures CPU cost of waiting-group classification, not the physics or the GPU.
const {queues}=require('../junction/observations');
const assert=require('node:assert/strict');
for(const [count,lines] of [[32,8],[500,50],[500,4]]){
 const crossings=Array.from({length:lines},(_,i)=>{
  const link={id:'link'+i};
  return {link,members:[link],yaw:0,start:3,end:10,exit:12};
 });
 const people=Array.from({length:count},(_,i)=>({
  id:i,metric:'pedestrian',speed:0,queueSeconds:2,progress:1,pose:{x:i%lines*5,y:0,z:-Math.floor(i/lines)},
  route:{passages:[crossings[i%lines]]},blockerId:i>=lines?i-lines:null,
  blockReason:i>=lines?'行人排隊':'行人號誌等待'
 }));
 let samples=[];
 for(let i=0;i<55;i++){
   const t=performance.now();
   const groups=queues(people);
   const ms=performance.now()-t;
   assert.equal(groups.length,lines);
   assert.equal(groups.reduce((n,g)=>n+g.ids.length,0),count);
   if(i>=5)samples.push(ms);
 }
 samples.sort((a,b)=>a-b);
 console.log(JSON.stringify({count,lines,runs:samples.length,p50ms:+samples[24].toFixed(3),p95ms:+samples[47].toFixed(3)}));
}
