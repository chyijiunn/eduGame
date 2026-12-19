/**
 * 沙丘 | eduGame GAME_LIST id: dune
 * 原創曲面沙丘 + 有限量飄沙粒子（入口視覺效果，非 CFD 解算）。
 * 固定沙丘網格可建立場景碰撞；動態細沙使用 Points，不建立碰撞體。
 */
export default function createModel({THREE,group,addAnimation,seed}) {
  const nx=26,nz=20,w=3.7,d=3.25;
  const vertices=[],indices=[],colors=[];
  const c1=new THREE.Color(0xc59a60),c2=new THREE.Color(0xe8c88c);
  function height(x,z){
    const ridge=z+.20*Math.sin(x*1.15)-.26*x;
    const windward=Math.exp(-Math.pow(ridge*1.05,2));
    const slip=Math.exp(-Math.pow((ridge-.36)*2,2));
    return .14+1.28*Math.exp(-Math.pow(x/1.70,2))*(.78*windward+.38*slip);
  }
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
    const x=(i/nx-.5)*w,z=(j/nz-.5)*d;
    const y=height(x,z);
    vertices.push(x,y+.18,z);
    const tone=Math.min(1,Math.max(0,.23+.51*y+.15*Math.sin(x*5.2+z*3.6)));
    const c=c1.clone().lerp(c2,tone);colors.push(c.r,c.g,c.b);
  }
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
    const a=j*(nx+1)+i,b=a+1,c=a+nx+1,e=c+1;
    indices.push(a,c,b,b,c,e);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();
  const dune=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide,flatShading:true}));
  dune.name='靜態沙丘地形';group.add(dune);
  // 幾條簡潔風蝕紋線，僅供視覺提示。
  for(let j=0;j<6;j++){
    const pts=[];for(let i=0;i<=18;i++){
      const x=-1.4+i*.15,z=-.75+j*.27+.08*Math.sin(x*2.3+j);
      pts.push(new THREE.Vector3(x,height(x,z)+.214,z));
    }
    const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:0xf6ddb0,transparent:true,opacity:.40}));
    group.add(line);
  }
  const count=42,p=new Float32Array(count*3),seeds=[];
  let state=(seed>>>0)||12;function rnd(){state=(1664525*state+1013904223)>>>0;return state/4294967296}
  for(let i=0;i<count;i++){
    const x=rnd()*3.6-1.8,z=rnd()*2.7-1.35,phase=rnd()*Math.PI*2,speed=.25+rnd()*.28;
    seeds.push({x,z,phase,speed});
  }
  const grainsGeo=new THREE.BufferGeometry();grainsGeo.setAttribute('position',new THREE.BufferAttribute(p,3));
  const grains=new THREE.Points(grainsGeo,new THREE.PointsMaterial({color:0xffe8be,size:.063,transparent:true,opacity:.76,depthWrite:false,sizeAttenuation:true}));
  group.add(grains);
  addAnimation(t=>{
    for(let i=0;i<count;i++){
      const s=seeds[i],x=((s.x+(t*s.speed))%3.6+3.6)%3.6-1.8;
      const z=s.z+.10*Math.sin(t*1.1+s.phase);
      p[i*3]=x;p[i*3+1]=height(x,z)+.24+.12*Math.abs(Math.sin(t*2+s.phase));p[i*3+2]=z;
    }
    grainsGeo.attributes.position.needsUpdate=true;
  });
}
