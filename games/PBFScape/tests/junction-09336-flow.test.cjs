'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {run:corner}=require('./corner-09336.cjs');
const {run:geometry}=require('./crossing-geometry-09336.cjs');
const {fixture}=require('./crossing-09335.cjs');
const S=require('../junction/simulation');

test('four sidewalk origins share a landing without reserving against the departing leader',()=>{
  const r=corner(417,'crossing','fixed',3,{peds:6,cars:0,duration:30,drain:600});
  assert.deepEqual(r.direction,[12,12]);
  assert.deepEqual(r.completed,[24,0]);
  for(const k of ['rejected','unfinished','roadStalls','paintedStalls','redEntries','oppositeTicks','ppOverlaps','incidents'])
    assert.equal(r[k],0,k+' '+JSON.stringify(r));
  assert(r.redClear>0&&r.counts.wheelchair>0);
});
test('continuous footway fragments plus a marked node clear on red as one crossing',()=>{
  const r=geometry('split',417);
  assert.equal(r.links.length,3);
  assert.deepEqual(r.failures,[],JSON.stringify(r));
  assert(r.onRed>0);
});
test('a shifted crossing node spans both curbs, including near a signal pole',()=>{
  for(const name of ['offset','z11']){
    const r=geometry(name,417);
    assert.deepEqual(r.failures,[],JSON.stringify(r));
  }
});
test('narrow collinear fragments taper just once without reversing',()=>{
  const j=fixture(1.6,false), [l,c,r]=j.pedestrianLinks;
  const mid={x:0,y:0,z:15};
  j.pedestrianLinks=[l,{...c,id:'w',b:mid},{...c,id:'e',a:mid},r];
  const s=S.create(j,{seed:417,pedestrianMode:'crossing',signalMode:'fixed'});
  for(const e of j.pedestrianEntries)assert(s.scheduleEvent({entryId:e.id,metric:'pedestrian',start:0,duration:1,count:1}));
  s.step(12);
  assert.equal(s.agents.length,2);
  for(const a of s.agents){
    const runs=a.route.passages,points=a.route.path.points;
    assert.equal(runs.length,1);
    assert.equal(runs[0].members.length,2);
    for(let i=1;i<points.length;i++)
      assert((points[i].x-points[i-1].x)*Math.sign(points.at(-1).x)>0);
  }
  s.step(2300);
  assert.equal(s.evaluation().pedestrian.completed,2);
});
test('rotating a curb turn must not fold the approach into the opposing lane',()=>{
  const old=process.env.ANGLE;
  try {
    process.env.ANGLE='27';
    const r=geometry('z11',732);
    assert.deepEqual(r.failures,[],JSON.stringify(r));
  } finally {
    if(old===undefined)delete process.env.ANGLE;
    else process.env.ANGLE=old;
  }
});
