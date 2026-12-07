'use strict';
// Exercises actual editor import/preview functions in a DOM/Canvas/Worker mock.
// Not a real browser test; no live map data or external service.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),os=require('node:os'),zlib=require('node:zlib'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pbf-preview-')),fixture=path.join(dir,'fixture.pbf');
cp.execFileSync(process.execPath,[path.join(__dirname,'test_092.cjs'),fixture]);
const makeFile=(name,bytes)=>Object.assign(new Blob([bytes]),{name});
const base={Blob,TextDecoder,TextEncoder,DecompressionStream,AbortController,setTimeout,clearTimeout,setInterval,clearInterval,console};
function harness(blockWorker=false){
 const els=new Map(),drawCalls=[];const canvas=new Proxy({}, {get:(o,k)=>o[k]??((...args)=>drawCalls.push([k,...args]))});
 const defaults={name:'Fixture',id:'fixture',coords:'22.9, 120.2',size:'500',cols:'2',rows:'2',widthKm:'1',heightKm:'1'};
 const el=id=>{if(!els.has(id))els.set(id,{value:defaults[id]||'',checked:false,disabled:false,hidden:false,textContent:'',width:640,height:320,addEventListener(){},setAttribute(){},replaceChildren(){},append(){},classList:{toggle(){}},getContext:()=>canvas});return els.get(id)};
 class FakeWorker{constructor(url){if(blockWorker)throw Error('mock worker blocked');const worker=this;const self={postMessage(m){setTimeout(()=>{if(!worker.terminated)worker.onmessage?.({data:m})},0)}};const context=vm.createContext({...base,self});context.importScripts=()=>vm.runInContext(read('tools/osm-pbf.js'),context);vm.runInContext(read('tools/osm-pbf-worker.js'),context);this.self=self}postMessage(data){this.self.onmessage({data})}terminate(){this.terminated=true}}
 const ctx=vm.createContext({...base,Worker:FakeWorker,document:{getElementById:el,querySelector:el,querySelectorAll:()=>[],createElement:()=>el(Symbol()),addEventListener(){}},localStorage:{getItem:()=>null,setItem(){}},SDGeocoder:{mount(){}},SDElevation:{matches:()=>false},SDWorkspace:{saveCity(){}},Option:class{}});
 for(const p of ['maps/osm-data.js','maps/tile-format.js','tools/osm-pbf.js','tools/editor.js'])vm.runInContext(read(p),ctx,{filename:p});
 const upload=async(name,bytes)=>{drawCalls.length=0;await el('source').onchange({target:{files:[makeFile(name,bytes)],value:name}});return el('importFeedback').textContent};
 return {el,upload,drawCalls,ctx};
}
(async()=>{try{
 const h=harness();let msg=await h.upload('tainan.osm.pbf',fs.readFileSync(fixture+'.tagless.pbf'));assert.match(msg,/已讀取 3 個物件/);assert.match(h.el('previewLabel').textContent,/1 個繪製要素/);assert.equal(h.el('coords').value,'23.00500000, 120.00500000');assert(h.drawCalls.some(c=>c[0]==='stroke'));assert.equal(h.el('fitSource').disabled,false);console.log('PASS worker handshake → decode → fitSource → actual drawPreview');
 h.el('confirm').checked=true;h.el('pack').onclick();assert.match(h.el('result').textContent,/道路分段 [1-9]/);assert.equal(h.el('zip').disabled,false);console.log('PASS preview data → actual pack → ZIP enabled');
 let old=h.el('previewLabel').textContent;msg=await h.upload('broken.pbf',Buffer.from('bad'));assert.match(msg,/匯入未完成.*截斷/);assert.match(msg,/先前圖資/);assert.equal(h.el('previewLabel').textContent,old);console.log('PASS malformed file visible error, earlier map preserved');
 const f=harness(true);msg=await f.upload('tainan.pbf',fs.readFileSync(fixture));assert.match(msg,/已讀取 8 個物件/);assert.match(f.el('previewLabel').textContent,/繪製要素/);console.log('PASS worker blocked → local decoder fallback → preview');
 const data=await require('./osm-pbf.js').decode(new Blob([fs.readFileSync(fixture)]));msg=await f.upload('fixture.json',Buffer.from(JSON.stringify(data)));assert.match(msg,/已讀取 8 個物件/);assert.match(f.el('previewLabel').textContent,/繪製要素/);msg=await f.upload('fixture.json.gz',zlib.gzipSync(JSON.stringify(data)));assert.match(msg,/已讀取 8 個物件/);assert.match(f.el('previewLabel').textContent,/繪製要素/);console.log('PASS JSON and gzip text regression');
 }finally{fs.rmSync(dir,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
