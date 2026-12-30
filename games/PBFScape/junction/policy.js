// Local inference records are independent of the historical manual checkpoint.
// Changes to the feature order or control semantics require a new prefix.
(function(root){
'use strict';
const D=root.CruxDQN||(typeof require==='function'?require('./dqn.js'):null);
const PREFIX='auto:1:', LIMIT=8*1024*1024, MAX=96;
const number=n=>Number.isFinite(n)?Math.round(n*1000):null;
const point=p=>p?[number(p.x),number(p.z),number(p.y||0)]:null;
const size=s=>new TextEncoder().encode(s).length;
function descriptor(j,shape,mode,policies={}){
 if(!shape)return null;
 const {node,actions,input}=shape,id=String(node),meta=j.metadata||{},origin=meta.sourceOrigin;
 const center=meta.center||{},site=j.nodes?.find(n=>String(n.id)===id);
 const loc=[origin?[origin.lat,origin.lon]:null,meta.city,point(center),point(site),id,meta.radius,meta.drivingSide];
 const groups=j.signalGroups.filter(g=>String(g.nodeId)===id);
 const moves=j.movements.filter(m=>String(m.nodeId)===id);
 const lanes=new Set(moves.flatMap(m=>[m.fromLane,m.toLane]));
 // Compare the actual mapping, not just an SG label, dimension or timestamp.
 const layout=JSON.stringify([mode,actions,input,
  groups.map(g=>[g.id,!!g.enabled,g.laneIds,g.movementIds]),
  moves.map(m=>[m.id,m.fromLane,m.toLane,m.turn,m.enabled!==false,m.points?.map(point)]),
  j.lanes.filter(l=>lanes.has(l.id)).map(l=>[l.id,l.roadId,l.enabled!==false,number(l.width),l.points.map(point)]),
  j.stopLines.filter(s=>lanes.has(s.laneId)).map(s=>[s.laneId,point(s.center),number(s.upstream||0)]),
  (j.pedestrianLinks||[]).filter(l=>l.isCrossing).map(l=>[l.id,point(l.a),point(l.b),number(l.width),policies[l.id]||'auto'])]);
 // An index suffix separates different configurations at the same site.
 // Compatibility still compares the entire layout before using a record.
 let tag=2166136261;
 for(let i=0;i<layout.length;i++)tag=Math.imul(tag^layout.charCodeAt(i),16777619);
 return {key:PREFIX+JSON.stringify(loc)+':'+(tag>>>0).toString(36),mode,node:id,layout,actions,input,city:String(meta.city||'未命名城市')};
}
function compact(cp){
 // Store no replay after the first gradient update. A short run (< 16 samples)
 // needs its partial first batch so that it can actually learn on resume.
 return {online:cp.online,config:cp.config,steps:cp.steps,updates:cp.updates,episodes:cp.episodes,
  rng:cp.rng,history:cp.history.slice(-1),replay:cp.updates?[]:cp.replay.slice(0,15)};
}
function valid(sample,desc){
 const n=sample?.online;
 return n&&Array.isArray(sample.history)&&sample.history.length<=1&&
  sample.history.every(h=>h&&Number.isFinite(h.reward)&&Number.isFinite(h.epsilon)&&h.ai?.vehicle&&h.fixed?.vehicle&&h.ai.pedestrian&&h.fixed.pedestrian)&&
  Array.isArray(sample.replay)&&sample.replay.length<=15&&sample.replay.every(t=>
    t?.state?.length===desc.input&&t.next?.length===desc.input&&t.mask?.length===desc.actions.length&&
    Number.isInteger(t.action)&&t.action>=0&&t.action<desc.actions.length&&Number.isFinite(t.reward))&&
  Array.isArray(sample.config?.weights)&&sample.config.weights.length===8&&sample.config.weights.every(Number.isFinite)&&
  n.input===desc.input&&n.output===desc.actions.length&&n.hidden===48&&
  ['steps','updates','episodes','rng'].every(k=>Number.isSafeInteger(sample[k])&&sample[k]>=0)&&
  Number.isInteger(sample.config?.decision)&&sample.config.decision>=2&&sample.config.decision<=20&&
  [n.input*48,48,48*n.output,n.output].every((len,i)=>{
   const a=n[['w1','b1','w2','b2'][i]];
   return Array.isArray(a)&&a.length===len&&a.every(v=>Number.isFinite(v)&&Math.abs(v)<1e6);
  });
}
function compatible(row,desc){
 return !!desc&&row?.schema===1&&row.key===desc.key&&row.node===desc.node&&row.layout===desc.layout&&
  JSON.stringify(row.actions)===JSON.stringify(desc.actions)&&valid(row.latest,desc)&&
  (!row.previous||valid(row.previous,desc));
}
function active(row){return row?.accepted?(row.previous||row.latest):null}
function policy(row,desc){
 const x=active(row);
 if(!x?.updates||!compatible(row,desc))return null;
 return {node:desc.node,input:desc.input,actions:desc.actions,interval:x.config.decision,choose(obs){
  const q=D.forward(x.online,obs.features).q;
  if(!q.every(Number.isFinite))throw Error('預測值無效');
  return D.best(q,obs.allowed);
 }};
}
function resume(t,x){
 // The caller checks the geometry against the current scene. Rebuild the
 // target network and use a clean replay buffer after a compact restart.
 if(!valid(x,{input:t.input,actions:t.actions}))throw Error('模型尺寸或權重不相容');
 t.restore({...x,version:1,signature:t.signature,actions:t.actions,target:x.online,pos:0});
}
function record(desc,cp,old,gate,label){
 const latest=compact(cp);
 if(!valid(latest,desc)||JSON.stringify(cp.actions)!==JSON.stringify(desc.actions)||String(cp.node)!==desc.node)throw Error('模型不符合路口');
 if(old&&!compatible(old,desc))throw Error('已有不相容的資料，請先檢查舊模型');
 const previous=active(old);
 const accept=!!(latest.updates&&gate?.pass);
 return {...desc,schema:1,latest,previous:accept?null:previous,accepted:!!(accept||previous),
  label,saved:Date.now(),revision:(old?.revision||0)+1,gate};
}
function storage(){
 if(!root.indexedDB)return Promise.reject(Error('瀏覽器無法使用 IndexedDB'));
 return new Promise((resolve,reject)=>{
  const q=indexedDB.open('CruxFlow-DQN',1);
  q.onupgradeneeded=()=>q.result.createObjectStore('checkpoints');
  q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);
 });
}
// Only visit new records. Never clear other site data or the old 'latest' slot.
async function transact(row=null,remove=null,expected=0){
 const db=await storage();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('checkpoints',row||remove?'readwrite':'readonly'),store=tx.objectStore('checkpoints');
  const records=new Map(),sizes=new Map(),errors=new Set();
  let error=null,total=0;
  const result=()=>({records,sizes,errors,total});
  tx.oncomplete=()=>resolve(result());
  tx.onabort=()=>reject(error||tx.error||Error('交易已中止'));
  const cur=store.openCursor(IDBKeyRange.bound(PREFIX,PREFIX+'\uffff'));
  cur.onsuccess=()=>{
   const c=cur.result;
   if(c){
    const len=size(c.key)+size(String(c.value));sizes.set(c.key,len);total+=len;
    try{const v=JSON.parse(c.value);if(v?.key!==c.key||v.schema!==1)throw Error();records.set(c.key,v)}catch{errors.add(c.key)}
    c.continue();return;
   }
   if(!row&&!remove)return;
   try{
    const key=remove||row.key;
    if(!key.startsWith(PREFIX))throw Error('無效的路口');
    if((records.get(key)?.revision||0)!==expected)throw Error('另一頁已更新模型，請重開此路口');
    total-=sizes.get(key)||0;
    if(remove){store.delete(key);records.delete(key);errors.delete(key);sizes.delete(key);return}
    if(errors.has(key))throw Error('舊資料損壞，請先手動移除');
    const value=JSON.stringify(row),len=size(value)+size(key);total+=len;
    if(total>LIMIT||(!sizes.has(key)&&sizes.size>=MAX))throw Error('模型庫已滿，請先移除不需要的路口');
    sizes.set(key,len);records.set(key,row);store.put(value,key);
   }catch(e){error=e;tx.abort()}
  };
 })}finally{db.close()}
}
const api={descriptor,compact,record,compatible,active,policy,resume,transact,MAX,LIMIT,PREFIX};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.CruxPolicies=api;
})(globalThis);
