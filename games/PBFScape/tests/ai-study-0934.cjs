'use strict';
// Offline, from project root. Run each of low, medium, high separately or all by default.
// node tests/ai-study-0934.cjs medium > study-medium.json
// node tests/ai-study-0934.cjs --initial medium > study-initial-medium.json
// node tests/ai-study-0934.cjs --verify    (compare the bundled evidence)
const assert = require('node:assert/strict');
const {fixture} = require('./multi-crossing-09337.cjs');
const S = require('../junction/simulation');
const D = require('../junction/dqn');
require('../junction/version');

const volumes = {low:[60,18], medium:[120,36], high:[240,72]};
const exits = {'in-1':'out-3','in-2':'out-4','in-3':'out-2','in-4':'out-1'};
const settings = {
  hour:7.5, day:'weekday', scenario:'auto', pedestrianMode:'crossing',
  vehicleMix:{car:1,motorcycle:0,truck:0,bus:0},
  pedMix:{adult:1,child:0,elder:0,wheelchair:0}
};
const config = {episodes:6,duration:150,decision:5,random:false,seed:934};
const tests = 4;
const sum = values => values.reduce((a,b)=>a+b,0);

function setup(volume) {
  assert(Object.hasOwn(volumes,volume),'Expected low, medium or high');
  const [cars,people] = volumes[volume], {j} = fixture(15);
  assert.equal(j.signalGroups.filter(g=>g.enabled&&g.nodeId==='c').length,4);
  for (const e of j.entryPoints) {
    e.profiles['weekday:vehicle'].fill(cars);
    e.od['weekday:vehicle'] = Object.fromEntries(j.exitPoints.map(d=>[d.id,Number(d.id===exits[e.id])]));
  }
  for (const e of j.pedestrianEntries) e.profiles['weekday:pedestrian'].fill(people);
  return j;
}

// Independent minimum-time audit, using the native event log in simulation seconds.
function transitions(sim) {
  let state = 'green', since = 0;
  const violations = [], log = [];
  const rules = {
    yellow:[['green'],5], 'all-red':[['yellow'],3],
    'walk-clearance':[['walk'],7], green:[['all-red','walk-clearance'],2],
    walk:[['all-red','walk-clearance'],2]
  };
  for (const {kind,time,group} of sim.phaseEvents) {
    if (kind==='request-green') continue;
    assert(Object.hasOwn(rules,kind),'Unexpected phase event '+kind);
    const [previous,min] = rules[kind];
    if (!previous.includes(state) || time-since<min-1e-6) violations.push({state,since,kind,time});
    state=kind; since=time;
    log.push([time,kind,group]);
  }
  return {log,violations};
}

// The centre may cross the curb one tick AFTER a permitted start. Intersect
// the pedestrian body and road stripe on both rectangles' axes. As in the
// crossing fixture, the flat drivable area ends .02 m inside the curb.
function touchesStripe(a,l) {
  const dx=l.b.x-l.a.x, dz=l.b.z-l.a.z, angle=Math.atan2(dx,dz);
  const x=a.pose.x-(l.a.x+l.b.x)/2, z=a.pose.z-(l.a.z+l.b.z)/2;
  const length=Math.hypot(dx,dz)-.04;
  for (const base of [angle,a.pose.yaw]) for(const axis of [base,base+Math.PI/2]) {
    const size=(yaw,long,wide)=>Math.abs(Math.cos(axis-yaw))*long+Math.abs(Math.sin(axis-yaw))*wide;
    if (2*Math.abs(x*Math.sin(axis)+z*Math.cos(axis))>=
        size(angle,length,l.width)+size(a.pose.yaw,a.length,a.width)-1e-6) return false;
  }
  return true;
}

// Read every 0.1 s without changing decisions. A separate native, unsplit retry
// of each volume's first validation pair checks this observer against Trainer.
function observe(sim,links) {
  const original = sim.step, seen = new Map(), entered = new Set();
  const firstContact = new Map();
  const trace = {arrivals:[],redStarts:[],redCentres:[],ticks:0};
  sim.step = function(n,diagnostics=true) {
    for (let k=0;k<n;k++) {
      original(1,false);
      trace.ticks++;
      for (const row of sim.evaluation().rows) {
        const last = seen.get(row.id) || 0;
        if (row.arrivals!==last) {
          assert(row.arrivals>last);
          trace.arrivals.push([trace.ticks,row.id,row.arrivals-last]);
          seen.set(row.id,row.arrivals);
        }
      }
      for (const a of sim.agents) {
        if (a.metric==='vehicle') {
          assert.equal(a.type,'car');
          assert.equal(a.route.exitId,exits[a.entryId]);
          continue;
        }
        assert.equal(a.type,'adult');
        if (entered.has(a.id)) continue;
        const l = links.get(a.route.crossingId);
        assert(l);
        const {x,z} = a.pose;
        if (!firstContact.has(a.id)&&touchesStripe(a,l)) {
          const signal=sim.pedestrianSignal(l);
          firstContact.set(a.id,{tick:trace.ticks,signal,x,z,length:a.length,committed:!!a.onCrosswalk});
          if (signal==='red') trace.redStarts.push([trace.ticks,a.id,l.id]);
        }
        // Preserve the original centre test for auditing differences.
        const dx=l.b.x-l.a.x, dz=l.b.z-l.a.z, len=Math.hypot(dx,dz);
        const along=((x-l.a.x)*dx+(z-l.a.z)*dz)/len;
        const across=Math.abs((x-l.a.x)*dz-(z-l.a.z)*dx)/len;
        if (along>=0 && along<=len && across<=l.width/2) {
          entered.add(a.id);
          assert(firstContact.has(a.id));
          if (sim.pedestrianSignal(l)==='red') trace.redCentres.push({
            tick:trace.ticks,id:a.id,crossing:l.id,x,z,firstContact:firstContact.get(a.id)});
        }
      }
    }
    if (diagnostics) return sim.stats();
  };
  return {trace,entered};
}

function checkCounts(s,r) {
  const st=s.stats();
  assert(Math.abs(r.elapsed-config.duration)<1e-6);
  assert.equal(st.requested,r.vehicle.arrivals+r.pedestrian.arrivals);
  assert.equal(st.done,r.vehicle.completed+r.pedestrian.completed);
  assert.equal(st.requested,st.done+st.active+st.queued+st.unroutable);
  assert.equal(st.requested-st.done,r.unfinished);
  return {active:st.active,queued:st.queued,unroutable:st.unroutable};
}

function run(t,index,validation,inspect=false) {
  const ep=t.begin(index,validation);
  const links=new Map(S.crossingLinks(t.scene).map(l=>[l.id,l]));
  assert.equal(links.size,4);
  assert.equal(ep.base.signalMode,'fixed');
  assert.equal(ep.sim.signalMode,'manual');
  for (const e of t.scene.pedestrianEntries) assert.equal(ep.sim.pedestrianRoutes.get(e.id).length,1);
  const traces=inspect?[observe(ep.sim,links),observe(ep.base,links)]:[];
  const choices=[];
  while (!ep.done) {
    if (inspect) {
      const obs=ep.sim.aiObservation(t.node);
      const idx=D.best(D.forward(t.online,obs.features).q,obs.allowed);
      assert(obs.allowed[idx] && obs.mask[idx]);
      const count=ep.counts[idx];
      t.step(ep);
      assert.equal(ep.counts[idx],count+1);
      choices.push([idx,obs.allowed.filter(Boolean).length]);
    } else t.step(ep);
  }
  const result=t.finish(ep);
  const counts={ai:checkCounts(ep.sim,result.ai),fixed:checkCounts(ep.base,result.fixed)};
  const arrivals=side=>side.rows.map(r=>[r.id,r.arrivals]);
  assert.deepEqual(arrivals(result.ai),arrivals(result.fixed));
  if (!inspect) return {result};
  assert.equal(result.epsilon,0);
  assert.equal(result.loss,null);
  assert.deepEqual(traces[0].trace.arrivals,traces[1].trace.arrivals);
  const {arrivals:events,ticks}=traces[0].trace;
  assert.equal(ticks,traces[1].trace.ticks);
  assert.equal(ticks*S.DT,config.duration);
  assert.equal(sum(events.map(e=>e[2])),result.ai.vehicle.arrivals+result.ai.pedestrian.arrivals);
  function audit(sim,{trace,entered}) {
    return {entered:entered.size,redStarts:trace.redStarts,redCentres:trace.redCentres,...transitions(sim)};
  }
  return {result,counts,ticks,events,choices,ai:audit(ep.sim,traces[0]),fixed:audit(ep.base,traces[1])};
}

function summary(records) {
  const collect = (r,k) => {
    const x=r.result[k];
    return {vehicleDelay:x.vehicle.delay,pedestrianDelay:x.pedestrian.delay,
      cars:x.vehicle.completed,people:x.pedestrian.completed,unfinished:x.unfinished,
      entryDisparity:x.fairness,incidents:x.incidents,unroutable:x.rejected,
      redStarts:r[k].redStarts.length,phaseViolations:r[k].violations.length};
  };
  return Object.fromEntries(Object.keys(collect(records[0],'ai')).map(name=>{
    const data = which => records.map(row=>collect(row,which)[name]);
    const ai=data('ai'), fixed=data('fixed'), delta=ai.map((x,i)=>x-fixed[i]);
    const mean=sum(delta)/records.length;
    const sd=Math.sqrt(sum(delta.map(d=>(d-mean)**2))/(records.length-1));
    return [name,{aiSum:sum(ai),fixedSum:sum(fixed),deltaMean:mean,deltaSd:sd,
      min:Math.min(...delta),max:Math.max(...delta)}];
  }));
}

function study(volume,initialOnly) {
  const j=setup(volume);
  const train=new D.Trainer(j,'c',settings,config);
  const initial=structuredClone(train.online);
  if (!initialOnly) for(let i=0;i<config.episodes;i++) run(train,i,false);
  const checkpoint=JSON.parse(JSON.stringify(train.checkpoint()));
  if (initialOnly) {
    assert.deepEqual(checkpoint.online,initial);
    assert.equal(checkpoint.updates,0);
  } else {
    assert.notDeepEqual(checkpoint.online,initial);
    assert(checkpoint.updates>0);
  }
  const t=new D.Trainer(j,'c',settings,config,checkpoint);
  assert.deepEqual(t.checkpoint(),checkpoint);
  const validation=Array.from({length:tests},(_,i)=>run(t,i,true,true));
  if (!initialOnly) assert.deepEqual(run(t,0,true).result,validation[0].result);
  assert.deepEqual(t.checkpoint(),checkpoint);
  const history=checkpoint.history;
  const episodes=history.concat(validation.map(r=>r.result));
  assert.equal(new Set(episodes.map(r=>r.seed)).size,(initialOnly?0:config.episodes)+tests);
  const totals=summary(validation);
  const failures=[];
  for (const metric of ['incidents','unroutable','redStarts','phaseViolations']) {
    if (totals[metric].aiSum||totals[metric].fixedSum) failures.push(metric);
  }
  if (episodes.some(r=>r.rejected)) failures.push('actionRejected');
  if (history.some(r=>r.ai.incidents||r.fixed.incidents||r.ai.rejected||r.fixed.rejected)) failures.push('training');
  if (failures.length) process.exitCode=1;
  return {volume,rates:volumes[volume],signature:t.signature,actions:t.actions,
    training:{steps:checkpoint.steps,updates:checkpoint.updates,history},
    validation,totals,repeatSeed:initialOnly?null:validation[0].result.seed,failures};
}

function verify(volume) {
  const read=tag=>require('../doc/evidence-0934/ai-study-'+tag+volume+'.json');
  const saved=read(''), initial=read('initial-');
  const [a,b]=[saved.results[0],initial.results[0]];
  assert.equal(saved.schema,'CruxFlow-AI-study/1');
  assert.equal(saved.version,'0.934');
  assert.deepEqual({...saved,results:[]},{...initial,results:[]});
  assert.deepEqual(saved.config,D.config(config));
  assert.deepEqual(saved.settings,settings);
  assert.equal(a.signature,b.signature);
  assert.deepEqual(a.rates,volumes[volume]);
  assert.deepEqual(a.rates,b.rates);
  assert(a.training.updates>0 && !b.training.updates);
  assert.equal(a.training.history.length,config.episodes);
  for(const r of [a,b]) {
    assert.equal(r.volume,volume);
    assert.equal(r.validation.length,tests);
    assert.deepEqual(summary(r.validation),r.totals);
    assert.deepEqual(r.failures,[]);
    const seeds=new Set(r.training.history.map(x=>x.seed));
    assert.equal(seeds.size,r.training.history.length);
    for (const x of r.validation) {
      assert(!seeds.has(x.result.seed));
      seeds.add(x.result.seed);
      assert.equal(x.ticks*S.DT,config.duration);
      assert.equal(x.choices.length*config.decision,config.duration);
      assert.equal(x.result.rejected,0);
      const arrivals=sum(x.events.map(e=>e[2]));
      for (const mode of ['ai','fixed']) {
        const v=x.result[mode],audit=x[mode];
        assert.equal(arrivals,v.vehicle.arrivals+v.pedestrian.arrivals);
        assert.equal(arrivals,v.vehicle.completed+v.pedestrian.completed+v.unfinished);
        assert.equal(v.incidents+v.rejected+audit.violations.length+audit.redStarts.length,0);
        for (const c of audit.redCentres) {
          assert.equal(c.firstContact.signal,'green');
          assert(c.firstContact.committed && c.firstContact.tick<c.tick);
        }
      }
    }
  }
  let different=0,choiceCount=0;
  for(const [i,x] of a.validation.entries()) {
    const y=b.validation[i];
    assert.equal(x.result.seed,y.result.seed);
    assert.deepEqual(x.events,y.events);
    assert.deepEqual(x.result.fixed,y.result.fixed);
    assert.deepEqual(x.fixed,y.fixed);
    if(x.choices.some(([k],i)=>k!==y.choices[i][0])) different++;
    choiceCount+=x.choices.filter(([,count])=>count>1).length;
  }
  return {volume,choiceCount,different,comparison:Object.fromEntries(
    Object.entries(a.totals).map(([metric,v])=>[metric,
      {trained:v.aiSum,initial:b.totals[metric].aiSum,fixed:v.fixedSum}]))};
}

const selected=process.argv.slice(2);
if (selected[0]==='--verify') {
  console.log(JSON.stringify(Object.keys(volumes).map(verify),null,2));
  return;
}
const initialOnly=selected[0]==='--initial';
if (initialOnly) selected.shift();
const data={
  schema:'CruxFlow-AI-study/1',version:globalThis.PBFCruxVersion.version,node:process.version,
  source:'synthetic multi-crossing-09337 fixture(15)',controlledNode:'c',
  units:{rates:'vehicles and people per entrance per hour',tickSeconds:S.DT,
    vehicleDelay:'vehicle seconds',pedestrianDelay:'person seconds',entryDisparity:'seconds per arrival'},
  columns:{events:['tick','entry:metric','count'],choices:['action index','allowed actions'],
    log:['seconds','event','group'],redStarts:['tick','agent','crossing']},
  settings,exits,config:D.config(config),validationEpisodes:tests,
  results:(selected.length?selected:Object.keys(volumes)).map(volume=>study(volume,initialOnly))
};
const json=JSON.stringify(data,(_,v)=>{
  if (typeof v==='number') assert(Number.isFinite(v));
  return v;
});
assert.deepEqual(JSON.parse(json),data);
console.log(json);
