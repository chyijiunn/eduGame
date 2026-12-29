'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../junction/simulation'),{run,fixture,extent}=require('./crossing-09335.cjs');

function check(r,n){
  for(const k of ['incidents','pvOverlaps','ppOverlaps','redEntries','roadStalls','oppositeTicks','rejected'])
    assert.equal(r[k],0,k+' '+JSON.stringify(r));
  assert.equal(r.entered,2*n);assert.equal(r.cleared,2*n);
  assert.deepEqual(r.direction,[n,n]);assert.deepEqual(r.arrivals,r.completed);
}
test('two queues clear a marked crossing in both directions even after the light changes',()=>{
  const options={duration:10,drain:230,peds:6,cars:1,bent:true};
  const result=run(417,'crossing','fixed',2.5,options);
  check(result,6);assert(result.redClear>0);
  assert.deepEqual(run(417,'crossing','fixed',2.5,options),result);
});
test('full outdoor mode and narrow crosswalk keep queues on the sidewalk',()=>{
  check(run(417,'full','fixed',1.5,{duration:30,drain:350,peds:6,cars:1,bent:false}),6);
});
test('detectors see a queue around a sidewalk bend',()=>{
  for(const mode of ['actuated','maxpressure','mpc']){
    check(run(417,'crossing',mode,2.5,{duration:10,drain:180,peds:6,cars:2,bent:true}),6);
  }
});
test('blocked landing holds at the near curb, wheelchair then clears through a signal change',()=>{
  const j=fixture(3,false),s=S.create(j,{pedestrianMode:'crossing',signalMode:'manual',
    pedMix:{adult:0,elder:0,child:0,wheelchair:100}});
  const node=s.getPlan()[0].nodeId;
  s.setPedPolicy('cw','dedicated');assert(s.requestSignal(node,'@walk'));s.step(140);
  assert.equal(s.pedestrianSignal('cw'),'green');
  const path=S.path([{x:4.9,y:0,z:14.37},{x:20,y:0,z:14.37}]);
  const obstacle={id:9000,type:'adult',metric:'pedestrian',entryId:'blocked',width:.55,length:.42,height:1.72,
   route:{path,local:true,zones:[]},progress:0,pose:S.pose(path,0),speed:0,target:0,areaWalk:true,wait:0};
  s.agents.push(obstacle);
  assert(s.scheduleEvent({entryId:'ped0',metric:'pedestrian',count:1,start:s.stats().elapsed,duration:1}));
  s.step(100);
  const a=s.agents.find(b=>b.entryId==='ped0');
  assert(a);assert.equal(a.type,'wheelchair');
  assert(a.pose.x+extent(a,Math.PI/2)<-3.98);assert(a.wait>2);
  s.agents.splice(s.agents.indexOf(obstacle),1);
  let entered=false,red=false,clear=false;
  for(let k=0;k<230;k++){
    const x=a.pose.x;s.step(1,false);
    if(a.pose.x>-2&&!entered){entered=true;assert(s.requestSignal(node,s.getPlan()[0].phases[0].id));}
    if(!entered)continue;
    if(a.pose.x-extent(a,Math.PI/2)>3.98){clear=true;break;}
    assert(a.pose.x>x+.075);assert(a.speed<=a.target+1e-6);
    if(s.pedestrianSignal('cw')==='red')red=true;
    assert(j.signalGroups.every(g=>s.signalState(g)==='red'));
  }
  assert(entered&&red&&clear);s.step(100);assert(!s.agents.includes(a));
});
