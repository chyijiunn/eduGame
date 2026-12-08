// API wiring test only: this is NOT Rapier/WASM or a physics validation.
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const src=fs.readFileSync(require('node:path').join(__dirname,'../engine/rapier.js'),'utf8');
function setup(){let c=vm.createContext({console,Math,Map,Set,Number,Float32Array,Uint32Array});vm.runInContext(`
const G=9.81,DT=1/120,v=(x=0,y=0,z=0)=>({x,y,z}),$=()=>null;
let scene={bounds:{minX:-10,maxX:10,minZ:-10,maxZ:10},buildings:[],walks:[],props:[{kind:'tree',x:2,z:2},{kind:'lamp',x:3,z:3},{kind:'signal',x:4,z:4},{kind:'crossing',x:5,z:5}]};
let profile={human:true,bike:false,width:.5,length:.5,bodyHeight:1.5,cabinHeight:0},cfg={mass:70,cg:.5},radius=.2,rest=.2,car={x:0,z:0,y:.48,yaw:0,vx:0,vz:0};let traffic={agents:[]};
const groundHeight=()=>0,verticalRoadMeshes=()=>{},aiDeck=()=>0,aiUpdateHeight=()=>{};let fallback=0;function collide(){fallback++}function trafficContact(){}
class Desc{setTranslation(x,y,z){this.p=v(x,y,z);return this}setRotation(q){this.q=q;return this}setCcdEnabled(){return this}setCanSleep(){return this}setMass(){return this}setFriction(){return this}setRestitution(){return this}}
class Body{constructor(d){this.p=d.p;this.q=d.q;this.lv=v()}setEnabledTranslations(){}setEnabledRotations(){}setTranslation(p){this.p={...p}}setRotation(q){this.q=q}setLinvel(l){this.lv={...l}}translation(){return this.p}linvel(){return this.lv}collider(){return new Desc()}}
class World{constructor(){this.b=[];this.steps=0}createCollider(d){return d}createRigidBody(d){let b=new Body(d);this.b.push(b);return b}removeRigidBody(b){this.b=this.b.filter(x=>x!==b)}free(){}step(){this.steps++;for(let b of this.b){b.p.x+=b.lv.x*this.timestep;b.p.z+=b.lv.z*this.timestep;if(b.p.x>1){b.p.x=1;b.lv.x=0}}}}
const fake={World,RigidBodyDesc:{dynamic:()=>new Desc()},ColliderDesc:{cuboid:()=>new Desc()}};
`,c);vm.runInContext(src,c);vm.runInContext('RAPIER=fake',c);return c}
test('static geometry includes poles/trunks but not painted crossings',()=>{let c=setup();let keys=vm.runInContext('[...rapierGeometry(scene).keys()].filter(k=>k.startsWith("prop:"))',c);assert.equal(keys.length,3);assert.ok(keys.some(k=>k.startsWith('prop:tree:')))});
test('contact mode steps once, reads corrected coordinates, and reports mode',()=>{let c=setup();let r=vm.runInContext(`buildRapierForProfile();let old=captureContactPoses();car.x=2;car.vx=240;stepRapierContacts(DT,old);({x:car.x,vx:car.vx,steps:rapierSteps,worldSteps:rapierWorld.steps,engine:rapierDiagnostics().engine})`,c);assert.equal(r.x,1);assert.equal(r.vx,0);assert.equal(r.steps,1);assert.equal(r.worldSteps,1);assert.equal(r.engine,'contact')});
test('failed contact step restores custom fallback',()=>{let c=setup();let r=vm.runInContext(`buildRapierForProfile();let old=captureContactPoses();rapierWorld.step=()=>{throw Error('mock failure')};stepRapierContacts(DT,old);({engine:engineMode,fallback,world:rapierWorld})`,c);assert.equal(r.engine,'custom');assert.equal(r.fallback,1);assert.equal(r.world,null)});
