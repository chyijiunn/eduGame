const {S,cross}=require('./signal-fixture-09335.cjs');
const configs=[{angles:[0,90,180,270]},{angles:[23,113,203,293],width:6},{angles:[69,180,0,249]},{angles:[0,90,185,269]}],axes=[[[0,2],[1,3]],[[0,2],[1,3]],[[0,3],[1,2]],[[0,2],[1,3]]];
let combined=0;
for (const [k,cfg] of configs.entries()){
 const j=cross(cfg),s=S.create(j),g=j.signalGroups,ids=g.map(m=>m.movementIds.find(id=>j.movements.find(q=>q.id===id).turn==='through'));
 let mismatch=0,greenOnly=0,yellowOnly=0;
 for(let t=0;t<2040;t++){
  const lamps=g.map((q,i)=>s.movementState(q,ids[i]));
  if(axes[k].some(([a,b])=>lamps[a]!==lamps[b])){
   mismatch++;combined++;
   if(lamps.includes('green'))greenOnly++;
   if(lamps.includes('yellow'))yellowOnly++;
  }
  s.step(1);
 }
 console.log(cfg,{mismatch,greenOnly,yellowOnly});
}
console.log('total',combined,'/8160');
