const target=require('node:path').resolve(process.argv[2]||require('node:path').join(__dirname,'..'));
const C=require(target+'/junction/core.js'), S=require(target+'/junction/simulation.js');
function cross({width=8,angles=[0,90,180,270],lanes=2,rate=0}={}){
 const node=(key,x,z)=>({key,x,z,y:0,in:[],out:[]}),c=node('c',0,0),nodes=[c],roads=[],edges=[];
 for(const [i,deg] of angles.entries()){
  const theta=deg*Math.PI/180,b=node('n'+i,200*Math.sin(theta),200*Math.cos(theta));nodes.push(b);
  const r={id:b.key,a:c,b,width,highway:'residential',tags:{lanes},level:0};roads.push(r);
  for(const [a,d] of [[c,b],[b,c]]){
   const e={a,b:d,r,level:0,yaw:Math.atan2(d.x-a.x,d.z-a.z),off:width/4};a.out.push(e);d.in.push(e);edges.push(e);
  }
 }
 const scene={name:'cross',origin:{lat:23,lon:120},roads,walks:[],buildings:[]},g={nodes:new Map(nodes.map(n=>[n.key,n])),edges};
 const j=C.snapshot(scene,g,c,100,{raw:{elements:[{type:'node',id:1,lat:23,lon:120,tags:{highway:'traffic_signals'}}]}});
 for(const e of j.entryPoints)e.profiles={'weekday:vehicle':Array(97).fill(rate),'weekday:bicycle':Array(97).fill(0)};
 return j;
}
module.exports={S,cross};
