// Opt-in physical integration tests. Requires the same Rapier compat 0.19.3 bundle as the page.
// node tests/rapier-bike-wasm-09334.cjs /absolute/path/to/rapier.mjs
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');
async function main(){
 const file=process.argv[2]||path.join(root,'libs/rapier/rapier.mjs');if(!fs.existsSync(file)){console.error('NOT-RUN: Rapier compat module missing:',file);process.exitCode=2;return}
 const mod=await import(pathToFileURL(path.resolve(file)).href),R=mod.default||mod;await R.init();
 function run({grade=0,wall=false,turn=0,hz=120,reverse=false,seconds=5}={}){
  const ctx=vm.createContext({console,structuredClone,document:{getElementById:()=>null},realRapier:R});
  const load=p=>vm.runInContext(fs.readFileSync(path.join(root,p),'utf8'),ctx,{filename:p});load('engine/core.js');load('vehicles/catalog.js');
  vm.runInContext(`let profile=vehicleCatalog.motorcycle,cfg={...profile.tune,weather:1},scene={kind:'test',bounds:{minX:-1000,maxX:1000,minZ:-1000,maxZ:1000},buildings:[],walks:[],props:[],bgrid:new Map(),spawn:{x:0,z:-8,yaw:0}},traffic={agents:[]},camPos=null;
   let clearInput=()=>{keys.clear();analog=analogDrive=0},spawnSurface=()=>0,terrain=(x,z,mu=cfg.mu)=>({h:Math.max(0,Math.min(z,20))*${grade},mu}),playerWheelCeiling=()=>Infinity,waterForces=()=>({drive:1,x:0,y:0,z:0}),groundHeight=(s,x,z)=>terrain(x,z).h,verticalRoadMeshes=()=>{},pointPoly=()=>false,waterAt=()=>null,aiDeck=()=>0,aiUpdateHeight=()=>{};`,ctx);
  load('engine/rapier.js');load('engine/vehicle.js');load('engine/motorcycle-rapier.js');
  // Actual Rapier trimesh with level/ramp/level joins. Contact solver is not mocked.
  return vm.runInContext(`rapierGeometry=function(){let out=new Map(),pts=[],indices=[];for(let z of [-1000,0,20,1000])pts.push(-1000,terrain(0,z).h,z,1000,terrain(0,z).h,z);for(let i=0;i<3;i++){let a=i*2,b=a+1,c=a+2,d=a+3;indices.push(a,c,b,b,c,d)}out.set('test:road',{mesh:{pts,indices}});if(${wall})out.set('test:wall',{x:0,y:1.5,z:4,hx:40,hy:1.5,hz:.15,theta:0});return out};reset();RAPIER=realRapier;buildRapierForProfile();let result={samples:[],maxRatio:0,finite:true,mode:'bike3d'};let dt=1/${hz};for(let i=0;i<${seconds}*${hz};i++){let t=i*dt;keys.clear();keys.add(${reverse}&&t>=4?'KeyS':'KeyW');analog=t>=1&&t<3?${turn}:0;physics(dt);result.mode=engineMode;result.finite&&=[car.x,car.y,car.z,car.vx,car.vy,car.vz,car.yaw,car.roll,car.pitch].every(Number.isFinite);for(let w of wheel)if(w.load>0)result.maxRatio=Math.max(result.maxRatio,Math.hypot(w.fx,w.fz)/(cfg.mu*w.load));if((i+1)%${hz}===0)result.samples.push({t:(i+1)*dt,x:car.x,y:car.y,z:car.z,kmh:Math.hypot(car.vx,car.vz)*3.6,yaw:car.yaw,gear:car.gear,contacts:[...bikeDiagnostics.contacts],loads:wheel.map(w=>w.load)});if(engineMode!=='bike3d')break}dropRapier();JSON.stringify(result)`,ctx);
 }
 const parse=o=>JSON.parse(run(o)),check=r=>{assert.equal(r.mode,'bike3d');assert(r.finite);assert(r.maxRatio<=1.002);};
 let flat=[120,240,480].map(hz=>parse({hz}));flat.forEach(check);let speeds=flat.map(r=>r.samples.at(-1).kmh);console.log('flat:',JSON.stringify(flat));assert(speeds.every(s=>s>20));assert((Math.max(...speeds)-Math.min(...speeds))/speeds[2]<=.15);
 for(let grade of [.12,-.12,.25]){let r=parse({grade,seconds:8});console.log('ramp:',grade,JSON.stringify(r));check(r);assert(r.samples.at(-1).z>20);}
 let wall=parse({wall:true,reverse:true,seconds:8});console.log('wall and reverse:',JSON.stringify(wall));check(wall);assert(Math.max(...wall.samples.map(x=>x.z))<4.2);assert(wall.samples.at(-1).z<wall.samples[3].z-1);assert(wall.samples.at(-1).gear===-1);
 let left=parse({turn:-1}),right=parse({turn:1});console.log('turn:',JSON.stringify({left,right}));check(left);check(right);assert(Math.abs(left.samples[2].yaw)>0.2);assert(Math.abs(right.samples[2].yaw)>0.2);assert(Math.abs(left.samples[2].yaw+right.samples[2].yaw)<.2);
 console.log('PASS: real Rapier physical fixtures');
}
main().catch(e=>{console.error(e);process.exitCode=1});
