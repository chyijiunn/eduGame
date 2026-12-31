/* Actual offscreen simulation and DQN training; same engine, no mock data. */
'use strict';
importScripts('version.js?v=09351','core.js?v=09351','demand.js?v=09351','pedestrian-area.js?v=09351','simulation.js?v=09351','dqn.js?v=09351','policy.js?v=09351');
let stopping=false,busy=false;
const yieldTask=()=>new Promise(resolve=>setTimeout(resolve,0));
const summarize=r=>({seed:r.seed,reward:r.reward,incidents:r.ai.incidents,baseline:r.fixed.incidents,
 vehicles:r.ai.vehicle.completed,pedestrians:r.ai.pedestrian.completed,unfinished:r.ai.unfinished,
 fixedVehicles:r.fixed.vehicle.completed,fixedPedestrians:r.fixed.pedestrian.completed,fixedUnfinished:r.fixed.unfinished,
 delay:r.ai.vehicle.delay+r.ai.pedestrian.delay,fixedDelay:r.fixed.vehicle.delay+r.fixed.pedestrian.delay,rejected:r.rejected});
async function evaluate(t,prior){
 // Disjoint from the independent validation button's indices (0..19).
 const samples=[],previous=[];
 for(let i=0;i<3;i++){
  postMessage({type:'compare',count:i+1});
  for(const model of [t,prior]){
   if(!model)continue;
   const ep=model.begin(100+i,true);
   while(!ep.done&&!stopping){model.step(ep);await yieldTask()}
   if(stopping)return null;
   (model===t?samples:previous).push(summarize(model.finish(ep)));
  }
 }
 const mean=rs=>rs.reduce((a,x)=>a+x.reward,0)/rs.length;
 const score=mean(samples),old=prior?mean(previous):null;
 const safe=samples.every((s,i)=>s.rejected===0&&s.incidents<=s.baseline&&(!prior||s.incidents<=previous[i].incidents));
 return {samples,previous,score,old,safe,pass:safe&&Number.isFinite(score)&&(!prior||score>=old)};
}
onmessage=async({data:m})=>{
 if(m.type==='stop'){stopping=true;return}
 if(m.type!=='start'||busy)return;
 busy=true;stopping=false;
 try{
  const make=(options,cp)=>new CruxDQN.Trainer(m.scene,m.node,m.settings,options,cp);
  const t=make(m.options,m.checkpoint);
  if(!m.checkpoint&&m.warm)CruxPolicies.resume(t,m.warm);
  const validation=m.validation===true,start=performance.now();
  if(validation&&!m.checkpoint&&!m.warm)throw Error('先完成訓練或載入模型');
  postMessage({type:'ready',signature:t.signature,actions:t.actions,history:t.history,preferenceChanged:t.preferenceChanged});
  const count=validation?Math.min(20,t.c.episodes):t.c.episodes;
  let total=0,gate=null;
  for(let k=0;k<count&&!stopping;k++){
   const ep=t.begin(validation?k:t.episodes,validation);
   while(!ep.done&&!stopping){
    const prior=ep.elapsed,r=t.step(ep);total+=(ep.elapsed-prior)*2;
    postMessage({type:'progress',episode:k+1,count,...r,simulatedSeconds:total,speed:total/Math.max(.001,(performance.now()-start)/1000),validation});
    await yieldTask();
   }
   if(ep.done)postMessage({type:'episode',result:t.finish(ep)});
  }
  const checkpoint=validation?null:t.checkpoint();
  if(!validation&&!stopping&&t.updates){
   const o={...m.options,random:false,duration:Math.max(60,Math.min(120,t.c.duration))};
   const candidate=make(o),old=m.incumbent?make({...o,decision:m.incumbent.config.decision}):null;
   CruxPolicies.resume(candidate,CruxPolicies.compact(checkpoint));
   if(old)CruxPolicies.resume(old,m.incumbent);
   gate=await evaluate(candidate,old);
  }
  postMessage({type:'done',stopped:stopping,checkpoint,gate});
 }catch(e){postMessage({type:'error',message:e.message||String(e)})}
 finally{busy=false}
};
