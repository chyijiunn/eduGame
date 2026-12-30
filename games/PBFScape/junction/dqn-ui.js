/* Workbench uses a separate Worker and the exact same simulation as the interactive scene. */
(function(root){'use strict';const A=root.CruxDQN,V=root.PBFCruxVersion; if(!A||!root.CruxPolicies)return;
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function attach(container,api){let section=document.createElement('details');section.id='pj-ai-section';section.innerHTML=`<summary>AI 訓練工作台</summary>
<div class="pj-ai-overview"><strong data-ai-live></strong><button type="button" data-ai="activate" disabled>啟用 AI 控制</button>
<p data-ai-gate></p></div>
<details><summary>本機路口模型</summary><p data-ai-storage>建置路口後讀取</p>
<select aria-label="選擇已儲存的路口" data-ai-picker disabled></select>
<button type="button" data-ai="forget" disabled>移除所選模型</button>
<p>同一瀏覽器與網站自動保存。路口配置有變時會停用不相容的模型。達上限時請自行清理，系統不會自動刪除。</p>
<p>手動檢查點另存完整訓練回放，所有路口共用一份。自動存檔只留續訓及控制所需資料。</p></details>
<div class="pj-ai-grid"><button type="button" data-ai="preset"><span>獎勵偏好</span><b>均衡</b></button><button type="button" data-ai="random" aria-pressed="true"><span>交通情境</span><b>隨機</b></button><button type="button" data-ai="start"><span>開始／持續</span><b>訓練</b></button><button type="button" data-ai="stop" disabled><span>停止</span><b>訓練</b></button><button type="button" data-ai="validate"><span>獨立</span><b>驗證</b></button><button type="button" data-ai="reset"><span>重新</span><b>訓練</b></button><button type="button" data-ai="save"><span>儲存</span><b>檢查點</b></button><button type="button" data-ai="load"><span>載入</span><b>檢查點</b></button><button type="button" data-ai="export"><span>匯出</span><b>訓練紀錄</b></button></div><div class="pj-ai-fields">${[['episodes','訓練回合',10,1,1000,1],['duration','每回合秒數',120,20,3600,1],['decision','決策間隔（秒）',5,2,20,1],['lr','學習率',.001,.00001,.02,.0001],['gamma','折扣係數',.98,.5,.999,.001],['seed','訓練 Seed',417,1,2147483647,1]].map(([k,l,v,min,max,step])=>`<label>${l}<input data-ai-field="${k}" type="number" min="${min}" max="${max}" step="${step}" value="${v}"></label>`).join('')}</div><details><summary>自訂獎勵權重</summary>${A.labels.map((x,i)=>`<label class="pj-ai-weight"><span>${x} <b data-ai-weight-text="${i}"></b></span><input aria-label="${x}" data-ai-weight="${i}" type="range" min="0" max="100" step="1" value="${A.presets[0].weights[i]}"></label>`).join('')}</details><p data-ai-status role="status">請先建置路口並啟用號誌。</p><progress data-ai-progress max="100" value="0" style="width:100%"></progress><div data-ai-chart></div><p data-ai-result></p>`;container.append(section);
let worker=null,busy=false,checkpoint=null,history=[],validation=[],manifest=null,preset=0,random=true,status=section.querySelector('[data-ai-status]'),result=section.querySelector('[data-ai-result]'),progress=section.querySelector('[data-ai-progress]'),chart=section.querySelector('[data-ai-chart]');const b=k=>section.querySelector(`[data-ai="${k}"]`),inputs=[...section.querySelectorAll('[data-ai-weight]')],fields=[...section.querySelectorAll('[data-ai-field]')];
function options(){return {...Object.fromEntries(fields.map(x=>[x.dataset.aiField,+x.value])),random,weights:inputs.map(x=>+x.value)}}
function updateWeights(){let w=A.weights(inputs.map(x=>+x.value));w.forEach((x,i)=>section.querySelector(`[data-ai-weight-text="${i}"]`).textContent=(x*100).toFixed(1)+'%')}
function setBusy(on){busy=on;for(let k of ['start','validate','reset','load','save','preset','random'])b(k).disabled=on;for(let x of [...fields,...inputs])x.disabled=on;b('stop').disabled=!on}
function render(){let h=history.slice(-80),vals=h.map(x=>x.reward).filter(Number.isFinite),loss=h.map(x=>x.loss).filter(Number.isFinite),lo=Math.min(-.01,...vals),hi=Math.max(.01,...vals),lmax=Math.max(.001,...loss);let pts=(key,min,max)=>h.map((x,i)=>Number.isFinite(x[key])?`${34+i/Math.max(1,h.length-1)*244},${112-(x[key]-min)/(max-min)*90}`:null).filter(Boolean).join(' ');chart.innerHTML=`<svg viewBox="0 0 290 145" style="display:block;width:100%;height:auto" role="img" aria-label="實際訓練曲線"><path d="M34 20V112H280" fill="none" stroke="#64748b"/><text x="2" y="22" fill="currentColor" font-size="9">${hi.toFixed(2)}</text><text x="2" y="112" fill="currentColor" font-size="9">${lo.toFixed(2)}</text>${h.length?`<polyline points="${pts('reward',lo,hi)}" fill="none" stroke="#38bdf8" stroke-width="2"/><polyline points="${pts('loss',0,lmax)}" fill="none" stroke="#cbd5e1" stroke-width="1.4" stroke-dasharray="4 2"/>`:''}<text x="34" y="128" fill="currentColor" font-size="10">獎勵（藍） · Loss（灰，獨立尺度）</text><text x="34" y="141" fill="currentColor" font-size="10">${h.length?h[0].episode+'–'+h.at(-1).episode+' 回合':'尚無完成回合'}</text></svg>`;let x=(validation.length?validation:history).at(-1),tail=history.slice(-10),mean=tail.reduce((s,v)=>s+v.reward,0)/Math.max(1,tail.length),sd=Math.sqrt(tail.reduce((s,v)=>s+(v.reward-mean)**2,0)/Math.max(1,tail.length));result.textContent=x?`${x.validation?'驗證':'訓練'} #${x.episode} · Seed ${x.seed} · 平均獎勵 ${x.reward.toFixed(3)} · Loss ${x.loss==null?'—':x.loss.toFixed(4)} · ε ${x.epsilon.toFixed(3)}\nDQN / 固定：車輛 ${x.ai.vehicle.completed}/${x.fixed.vehicle.completed} · 行人 ${x.ai.pedestrian.completed}/${x.fixed.pedestrian.completed} · 未完成 ${x.ai.unfinished}/${x.fixed.unfinished} · 碰撞 ${x.ai.incidents}/${x.fixed.incidents}\n${validation.length?'獨立驗證 '+validation.length+' 回合；不更新權重。':'訓練資料不能證明泛化或收斂。'}\n最近 ${tail.length} 回合獎勵平均 ${mean.toFixed(3)} · 標準差 ${sd.toFixed(3)}`:'';}
function db(){return new Promise((resolve,reject)=>{if(!root.indexedDB)return reject(Error('IndexedDB 不可用'));let q=indexedDB.open('CruxFlow-DQN',1);q.onupgradeneeded=()=>q.result.createObjectStore('checkpoints');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
async function persist(cp){let d=await db();try{await new Promise((res,rej)=>{let t=d.transaction('checkpoints','readwrite');t.objectStore('checkpoints').put(cp,'latest');t.oncomplete=res;t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)})}finally{d.close()}}
async function load(){let d=await db();try{return await new Promise((res,rej)=>{let q=d.transaction('checkpoints','readonly').objectStore('checkpoints').get('latest');q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}finally{d.close()}}
async function save(){if(!checkpoint){status.textContent='尚無檢查點。';return}try{if(await load()&&!confirm('取代原本的手動檢查點？各路口自動存檔不受影響。'))return;await persist(checkpoint);status.textContent='檢查點已儲存於此瀏覽器 IndexedDB。'}catch(e){status.textContent='儲存失敗：'+e.message}}
function stop(){if(worker&&busy){worker.postMessage({type:'stop'});status.textContent='停止請求已送出；完成當前決策步後停止。'}}
const P=root.CruxPolicies,live=section.querySelector('[data-ai-live]'),usage=section.querySelector('[data-ai-storage]'),
 picker=section.querySelector('[data-ai-picker]'),comparison=section.querySelector('[data-ai-gate]'),
 badge=document.createElement('button');
badge.id='pj-ai-badge';badge.type='button';badge.hidden=true;badge.title='查看 AI 訓練工作台';
document.getElementById('pj-stage').append(badge);badge.onclick=()=>{api.open();section.open=true;section.scrollIntoView({block:'start'})};
let cache=null,bound=null,selection='',selectedRow=null,generation=0,reading=false,optOut=false,job=null,storageError='';
const kb=n=>(n/1024).toFixed(1)+' KiB';
function describe(ctx,id){
 return P.descriptor(ctx.scene,ctx.sim.aiShape(id),ctx.mode,ctx.policies);
}
function displayStorage(){
 if(!cache)return;
 usage.textContent='自動模型 '+cache.sizes.size+' / '+P.MAX+' 個 · '+kb(cache.total)+' / 8 MiB'+
  (cache.errors.size?' · 有損壞的記錄':'');
 picker.replaceChildren();
 for(const [key,len] of cache.sizes){
  const v=cache.records.get(key),option=document.createElement('option');
  option.value=key;
  option.textContent=(v?v.city+' · '+v.label+' · '+({crossing:'路口',full:'完整',none:'純車流'})[v.mode]+' · '+new Date(v.saved).toLocaleString('zh-TW'):'資料損壞')+' · '+kb(len);
  picker.append(option);
 }
 if(cache.sizes.has(selection))picker.value=selection;
 picker.disabled=b('forget').disabled=busy||!cache.sizes.size;
}
function describeGate(row){
 const g=row?.gate;
 if(!row)return '';
 if(!g)return '尚未更新權重，請繼續訓練至累計至少 16 次決策。';
 if(!Array.isArray(g.samples)||g.samples.length!==3||!g.samples.every(s=>s&&typeof s==='object'))return '沒有完整的對照資料。';
 const total=(k)=>g.samples.reduce((s,x)=>s+x[k],0);
 return (g.pass?'採用本次模型':row.previous?'保留先前模型':'本次未通過安全檢查')+
  ' · 3 次對照合計（新模型／固定）\n車輛 '+total('vehicles')+' / '+total('fixedVehicles')+
  ' · 行人 '+total('pedestrians')+' / '+total('fixedPedestrians')+
  '\n未完成 '+total('unfinished')+' / '+total('fixedUnfinished')+
  ' · 事故 '+total('incidents')+' / '+total('baseline')+
  '\n總延滯 '+Math.round(total('delay'))+' / '+Math.round(total('fixedDelay'))+' 秒'+
  (g.score<0?'\n綜合獎勵低於固定時制，建議續訓。':'');
}
function select(force=false){
 const ctx=api.state();if(!ctx||busy)return;
 if(!force&&bound===String(ctx.node))return;
 const desc=describe(ctx,ctx.node),key=desc?.key||'';
 bound=String(ctx.node);
 const row=cache?.records.get(key),match=P.compatible(row,desc);
 if(key!==selection||force){
  selection=key;selectedRow=match?row:null;checkpoint=null;manifest=null;
  history=selectedRow?.latest.history||[];validation=[];render();progress.value=0;
  if(match)applyConfig(row.latest.config);
  comparison.textContent=describeGate(selectedRow);
  status.textContent=storageError||(!desc?'這個路口沒有可控制的號誌。':reading?'正在讀取路口模型…':
   match?'已載入 '+api.label(ctx.node)+' · 累計 '+row.latest.episodes+' 回合。':
   row?'配置不相容，維持原控制。':'此配置尚未訓練，完成後自動儲存。');
  displayStorage();
 }
}
function applyConfig(c){
 for(const input of fields)if(Number.isFinite(c[input.dataset.aiField]))input.value=c[input.dataset.aiField];
 random=c.random!==false;b('random').setAttribute('aria-pressed',String(random));
 b('random').querySelector('b').textContent=random?'隨機':'目前設定';
 inputs.forEach((x,i)=>x.value=Math.round(c.weights[i]*100));updateWeights();
 b('preset').querySelector('b').textContent='模型設定';
}
function view(){
 const ctx=api.state();
 if(!ctx){badge.hidden=true;return}
 select();
 const list=ctx.sim.aiStatus(),on=ctx.sim.signalMode==='dqn',a=list.find(r=>String(r.node)===String(ctx.node));
 const sum=list.reduce((s,r)=>s+r.decisions,0);
 live.dataset.decisions=sum;live.dataset.count=on?list.length:0;
 live.dataset.active=on&&a?'yes':'no';
 live.textContent=api.label(ctx.node)+' · '+(on&&a?'AI 控制中 · '+a.decisions+' 次決策 · '+a.changes+' 次切換請求':
  a?'模型已就緒 · AI 未啟用':on?'此處固定時制':reading?'讀取模型中':'此處未套用 AI');
 badge.hidden=!on&&!busy;
 badge.textContent=busy?'AI 工作台 · 處理中':'AI · '+list.length+' 路口 · '+sum+' 次決策';
 b('activate').disabled=busy||!list.length;
 b('activate').textContent=on?'改用固定時制':'啟用 AI 控制';
}
function connect(force=false){
 const ctx=api.state();if(!ctx)return;
 const list=[];
 for(const node of new Set(ctx.scene.signalGroups.filter(g=>g.enabled).map(g=>g.nodeId))){
  const desc=describe(ctx,node);if(!desc)continue;
  const row=cache?.records.get(desc.key),p=P.policy(row,desc);
  if(p)list.push(p);
 }
 if(force)optOut=false;
 api.install(list,!optOut);
 view();
}
function close(){
 ++generation;worker?.terminate();worker=null;job=null;setBusy(false);reading=false;
 checkpoint=manifest=selectedRow=null;history=[];validation=[];selection='';bound=null;
 optOut=false;badge.hidden=true;cache=null;
}
async function bind(){
 const ctx=api.state();if(!ctx)return;
 bound=null;
 const id=++generation;
 if(cache){select(true);connect();return}
 reading=true;view();
 try{const result=await P.transact();if(id!==generation)return;
  cache=result;storageError='';
 }catch(e){if(id!==generation)return;storageError='無法讀取本機模型，沿用原控制。'+e.message}
 reading=false;select(true);connect();
}
function changed(){
 const ctx=api.state();if(!ctx)return;
 ctx.sim.setPolicies([]);bound=null;select(true);connect();
}
function finish(){
 worker?.terminate();worker=null;job=null;setBusy(false);displayStorage();view();
}
async function complete(m){
 const ctx=api.state(),run=job;
 if(!run||!ctx)return;
 if(m.checkpoint){checkpoint=m.checkpoint;history=checkpoint.history}
 render();
 if(m.stopped||run.val){
  status.textContent=m.stopped?'已停止，未取代自動存檔。':'已完成獨立驗證。';finish();return;
 }
 b('stop').disabled=true;
 try{
  const prior=cache?.records.get(run.desc.key);
  const row=P.record(run.desc,checkpoint,prior,m.gate,run.label);
  const result=await P.transact(row,null,prior?.revision||0);
  cache=result;if(job!==run)return;
  if(P.compatible(row,describe(ctx,ctx.node))){selectedRow=row;selection=row.key;comparison.textContent=describeGate(row)}
  connect(true);
  status.textContent=run.label+' 已自動儲存 · '+kb(cache.sizes.get(row.key))+
    (row.previous?' · 保留表現較佳的舊模型。':row.accepted?' · 已可接管。':' · 尚未接管。');
 }catch(e){
  if(job!==run)return;
  // A second tab may have filled the library after the last read.
  try{const fresh=await P.transact();if(job!==run)return;cache=fresh}catch{}
  if(job!==run)return;
  status.textContent='自動儲存失敗。'+e.message+'。目前模型仍可匯出。';
 }
 finish();
}
function start(val=false,fresh=false){
 if(busy||reading)return;
 try{
  const ctx=api.snapshot(),state=api.state();if(!ctx||!state)throw Error('請先建置路口');
  const desc=describe(state,ctx.node);if(!desc)throw Error('請先啟用號誌');
  const row=cache?.records.get(desc.key),prior=P.compatible(row,desc)?row:null;
  const cp=fresh?null:checkpoint,warm=fresh?null:prior?.latest;
  if(val&&!cp&&!warm)throw Error('先完成訓練');
  api.pause();job={desc,label:api.label(ctx.node),val};manifest=ctx;
  worker?.terminate();worker=new Worker(new URL('junction/dqn-worker.js?v='+V.build,document.baseURI));
  validation=[];setBusy(true);displayStorage();view();status.textContent='建立無畫面訓練環境…';progress.value=0;
  worker.onerror=e=>{status.textContent='Worker 錯誤。'+e.message;finish()};
  worker.onmessage=({data:m})=>{
   if(m.type==='ready'){history=m.history;status.textContent='合法時相動作 '+m.actions.length+' 個'+(m.preferenceChanged?' · 已重設舊回放':'');render()}
   else if(m.type==='progress'){
    progress.value=100*((m.episode-1)+m.elapsed/Math.max(1,+options().duration))/m.count;
    status.textContent=(m.validation?'驗證':'訓練')+' '+m.episode+'/'+m.count+' · '+m.elapsed.toFixed(0)+' 秒 · '+m.speed.toFixed(1)+'×（兩模擬合計）';
   }else if(m.type==='episode'){
    if(m.result.validation)validation.push(m.result);else history=[...history,m.result].slice(-1000);
    render()
   }else if(m.type==='compare')status.textContent='訓練完成 · 對照固定時制及既有模型 '+m.count+' / 3';
   else if(m.type==='done')complete(m);
   else if(m.type==='error'){status.textContent='無法訓練。'+m.message;finish()}
  };
  worker.postMessage({type:'start',...ctx,options:options(),checkpoint:cp,warm,incumbent:P.active(prior),validation:val});
 }catch(e){status.textContent=e.message;finish()}
}
b('activate').onclick=()=>{optOut=api.state().sim.signalMode==='dqn';api.switchMode(optOut?'fixed':'dqn');view()};
b('forget').onclick=async()=>{
 if(!cache||!picker.value||busy)return;
 const key=picker.value;
 if(!confirm('移除這個路口的自動模型？\n'+picker.selectedOptions[0].textContent+'\n手動檢查點和其他路口會保留。'))return;
 try{cache=await P.transact(null,key,cache.records.get(key)?.revision||0);
 if(key===selection)select(true);displayStorage();connect();status.textContent='已移除此路口的自動模型。'}
 catch(e){status.textContent='移除失敗。'+e.message}
};
b('preset').onclick=()=>{preset=(preset+1)%A.presets.length;let p=A.presets[preset];inputs.forEach((x,i)=>x.value=p.weights[i]);b('preset').querySelector('b').textContent=p.name;updateWeights()};inputs.forEach(x=>x.oninput=()=>{b('preset').querySelector('b').textContent='自訂';updateWeights()});b('random').onclick=()=>{random=!random;b('random').setAttribute('aria-pressed',String(random));b('random').querySelector('b').textContent=random?'隨機':'目前設定'};b('start').onclick=()=>start();b('validate').onclick=()=>start(true);b('stop').onclick=stop;b('reset').onclick=()=>{if(confirm('使用全新權重訓練？原模型會參與對照，手動檢查點會保留。'))start(false,true)};
b('save').onclick=save;
b('load').onclick=async()=>{try{
 const c=await load();if(!c)throw Error('找不到已儲存的手動檢查點');
 const ctx=api.snapshot();if(!ctx)throw Error('請先建置路口');
 new A.Trainer(ctx.scene,ctx.node,ctx.settings,options(),c);
 checkpoint=c;manifest=ctx;history=c.history||[];validation=[];render();status.textContent='已載入手動檢查點，可續訓或驗證。'
}catch(e){status.textContent=e.message}};
b('export').onclick=()=>{
 if(!checkpoint&&!selectedRow&&!validation.length){status.textContent='尚無成果。';return}
 api.download({schemaVersion:2,version:V.version,checkpoint,automatic:selectedRow,validation,manifest:manifest||api.snapshot(),labels:A.labels,limits:'simulation research only; not certified'},'cruxflow-dqn.json')
};
updateWeights();render();
return {stop,section,close,bind,changed,view,manual(mode){optOut=mode!=='dqn'},get checkpoint(){return checkpoint},get history(){return history}}}
root.CruxDQNUI={attach};})(globalThis);
