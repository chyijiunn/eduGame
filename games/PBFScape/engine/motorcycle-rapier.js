'use strict';
// B architecture: Rapier owns ALL rigid-body state. Custom tire and balance laws only apply forces.
let bikeShapes=[],bikeCG=0,bikeStallSeconds=0,bikeDiagnostics={supports:[],contacts:[],requestedForce:0};
function clearBikeRapier(){bikeShapes=[];bikeStallSeconds=0;bikeDiagnostics={supports:[],contacts:[],requestedForce:0};}
function bikeInertia(m){return v(m*.95*(profile.length/4.18)**2,m*1.55*(profile.length**2+profile.width**2)/(4.18**2+1.75**2),m*.22)}
function bikeMassProperties(body){body.setAdditionalMassProperties(cfg.mass,v(),bikeInertia(cfg.mass),{x:0,y:0,z:0,w:1},true);body.recomputeMassPropertiesFromColliders?.();rapierMass=cfg.mass;}
function bikeQuaternion(c){ // q = yaw * pitch * roll, body-local angles.
 const y=c.yaw/2,p=(c.pitch||0)/2,r=(c.roll||0)/2,cy=Math.cos(y),sy=Math.sin(y),cp=Math.cos(p),sp=Math.sin(p),cr=Math.cos(r),sr=Math.sin(r);
 return {x:cy*sp*cr+sy*cp*sr,y:sy*cp*cr-cy*sp*sr,z:cy*cp*sr-sy*sp*cr,w:cy*cp*cr+sy*sp*sr};
}
function buildRapierBike(){dropRapier();const R=RAPIER;try{rapierWorld=new R.World(v(0,-G,0));rapierWorld.timestep=DT;syncRapierStatics();const c=car,b=rapierWorld.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(c.x,c.y,c.z).setRotation(bikeQuaternion(c)).setCcdEnabled(true).setCanSleep(false));
 // Boxes approximate the visible motor, tank/seat, handlebar and rider. Wheels are ray contacts.
 bikeShapes=[];for(const [w,h,l,y,z] of [[.38,.37,1.18,.30+.13+.37/2,0],[.44,.24,.66,.30+.48+.24/2,.12],[.36,.12,.62,.30+.48+.12/2,-.42],[.76,.055,.11,.30+.54+.055/2,.52],[.34,.50,.32,.30+.51+.50/2,-.22],[.25,.25,.26,.30+1.01+.25/2,-.17]]){
  const col=rapierWorld.createCollider(R.ColliderDesc.cuboid(w/2,h/2,l/2).setTranslation(0,y-cfg.cg,z).setMass(0).setFriction(.3).setRestitution(.05),b);bikeShapes.push({col,y,z});
 }
 bikeCG=cfg.cg;bikeMassProperties(b);b.setLinvel(v(c.vx,c.vy,c.vz),true);b.setAngvel(add(add(mul(rotateQ(bikeQuaternion(c),v(1,0,0)),c.wp||0),v(0,c.wy||0,0)),mul(rotateQ(bikeQuaternion(c),v(0,0,1)),c.wr||0)),true);rapierBody=b;engineMode='bike3d';rapierPhase='running motorcycle 3D';rapierFailure='';rapierSteps=0;bikeDiagnostics={supports:[],contacts:[],requestedForce:0};rapierUI();
 }catch(e){dropRapier();throw e}}
function bikeTireContact(body,q,p,lv,av,i,dt,driveT,brakeT){
 const w=wheel[i], [lx,lz]=wheelPos[i],attach=add(p,rotateQ(q,v(lx,-cfg.cg+.42,lz))), down=rotateQ(q,v(0,-1,0));
 const steer=i===0?car.steer:0;w.steer=steer;const hit=rapierWorld.castRayAndGetNormal(new RAPIER.Ray(attach,down),rest+radius+.22,true,RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC,undefined,undefined,body);
 let N=0,long=0,lat=0,normal=v(0,1,0),contact=attach,forward=v(),right=v(),mu=0,dist=rest+radius+.22;
 if(hit&&Number.isFinite(hit.timeOfImpact)&&hit.timeOfImpact>=0&&hit.normal.y>.35){normal=norm(hit.normal);dist=hit.timeOfImpact;contact=add(attach,mul(down,dist));let cpv=add(lv,cross(av,sub(contact,p)));let f=rotateQ(q,v(Math.sin(steer),0,Math.cos(steer)));forward=norm(sub(f,mul(normal,dot(f,normal))));right=norm(cross(normal,forward));long=dot(cpv,forward);lat=dot(cpv,right);
  // Spring compression along the ray; normal damping from relative contact-point velocity.
  const gap=dist-radius;N=gap<rest?clamp(cfg.spring*(rest-gap)-cfg.damper*dot(cpv,normal),0,cfg.mass*G*1.8):0;mu=terrain(contact.x,contact.z,cfg.mu,true,attach.y,false).mu;
 }
 w.len=clamp(dist-radius,.045,rest+.22);w.ground=N>0;w.load=N;
 const cap=Math.max(0,mu*N),slip=(w.omega*radius-long)/Math.max(2,Math.abs(long),Math.abs(w.omega*radius)),alpha=Math.atan2(lat,Math.max(2,Math.abs(long))),side=-cap*Math.tanh(alpha*5.5);
 if(i===1){const requested=driveT,sideReserve=Math.min(Math.abs(side),.85*cap),available=Math.sqrt(Math.max(0,cap*cap-sideReserve*sideReserve)),limit=.98*available*radius+profile.rotInertia*18,feedback=clamp(1-Math.max(0,slip*Math.sign(driveT)-.24)*1.5,.15,1);driveT=Math.sign(driveT)*Math.min(Math.abs(driveT),limit)*feedback;car.tcs=Math.abs(requested)>1?1-Math.abs(driveT/requested):0}
 const sol=motorcycleTireStep(w.omega,long,side,cap,driveT,brakeT,dt,cfg.mass);w.omega=clamp(sol.omega,-240,240);w.spin=(w.spin+w.omega*dt)%TAU;w.slip=sol.slip;w.alpha=alpha;w.fx=sol.forceL;w.fz=sol.forceS;
 const tire=add(mul(forward,sol.forceL),mul(right,sol.forceS)),force=add(mul(normal,N),tire);if(N>0)body.addForceAtPoint(force,contact,true);
 return {force,tire,torque:cross(sub(contact,p),force),normal,load:N,dist,collider:hit?.collider?.handle??null};
}
function readRapierBike(c,b,oldV,dt){const p=b.translation(),q=b.rotation(),lv=b.linvel(),av=b.angvel();if(![p.x,p.y,p.z,q.x,q.y,q.z,q.w,lv.x,lv.y,lv.z,av.x,av.y,av.z].every(Number.isFinite))throw Error('重機三維狀態非有限值');Object.assign(c,{x:p.x,y:p.y,z:p.z,q:{...q},vx:lv.x,vy:lv.y,vz:lv.z,wy:av.y,ax:(lv.x-oldV.x)/dt,az:(lv.z-oldV.z)/dt});const f=rotateQ(q,v(0,0,1)),r=rotateQ(q,v(1,0,0));c.yaw=Math.atan2(f.x,f.z);c.pitch=-Math.asin(clamp(f.y,-1,1));c.roll=Math.asin(clamp(r.y,-1,1));c.wp=dot(av,r);c.wr=dot(av,f);}
function stepRapierBike(dt){try{const c=car,b=rapierBody,p=b.translation(),q=b.rotation(),lv=b.linvel(),av=b.angvel(),f=rotateQ(q,v(0,0,1)),r=rotateQ(q,v(1,0,0)),vf=dot(lv,f),{throttle,brake,hand,steerInput}=driveInput(c,vf);c.engineLoad=throttle;c.braking=brake;c.steer=mix(c.steer,steerInput*mix(profile.steer,.12,clamp(Math.abs(vf)/42,0,1)),Math.min(1,dt*7));
 let ratio=c.gear<0?3.28:ratios[c.gear-1],wheelRpm=Math.abs(wheel[1].omega)*60/TAU;c.rpm=mix(c.rpm,clamp(wheelRpm*ratio*finalDrive,900,6800),Math.min(1,dt*13));c.shift=Math.max(0,c.shift-dt);if(c.gear>0&&c.shift===0){let roadRpm=Math.abs(vf)/radius*60/TAU*ratio*finalDrive;if(c.gear>1&&Math.abs(vf)/radius*60/TAU*ratios[0]*finalDrive<1900){c.gear=1;c.shift=.14}else if(roadRpm>5950&&c.gear<ratios.length&&Math.abs(wheel[1].slip)<.24){c.gear++;c.shift=.14}else if(roadRpm<1900&&c.gear>1){c.gear--;c.shift=.14}}
 ratio=c.gear<0?3.28:ratios[c.gear-1];c.shiftFactor=c.shift>0?1-.4*clamp(c.shift/.14,0,1):1;const hydro=waterForces(scene,c),torque=cfg.torque*clamp(1-.52*((c.rpm-3800)/3500)**2,.42,1)*throttle*ratio*finalDrive*.88*(c.gear<0?-1:1)*(c.gear<0&&vf<-10?0:1)*c.shiftFactor*hydro.drive;
 if(bikeCG!==cfg.cg){for(const s of bikeShapes)s.col.setTranslationWrtParent(v(0,s.y-cfg.cg,s.z));bikeCG=cfg.cg;bikeMassProperties(b)}else if(rapierMass!==cfg.mass)bikeMassProperties(b);
 b.resetForces(true);b.resetTorques(true);let net=v(),moment=v();const supports=[];for(let i=0;i<2;i++){const s=bikeTireContact(b,q,p,lv,av,i,dt,i===1?torque:0,brake*(i===0?profile.brakeFront:profile.brakeRear)+(hand&&i===1?profile.handBrake:0));supports.push(s);net=add(net,s.force);moment=add(moment,s.torque)}
 const speed=Math.hypot(lv.x,lv.z),drag=.5*1.225*profile.dragArea*speed+.012*cfg.mass*G/Math.max(speed,.5);b.addForce(v(hydro.x-lv.x*drag,hydro.y||0,hydro.z-lv.z*drag),true);
 // Active rider balance, not a locked rotation. Grounded only; cancellation is explicit control torque.
 if(supports.some(s=>s.load>0)){const I=bikeInertia(cfg.mass),roll=Math.atan2(r.y,rotateQ(q,v(0,1,0)).y),target=-Math.atan(clamp(dot(net,r)/(cfg.mass*G),-.65,.65))*clamp(Math.abs(vf)/3,0,1),axis=norm(v(f.x,0,f.z));const assist=clamp(-dot(moment,axis)+I.z*(18*(target-roll)-8*dot(av,axis)),-cfg.mass*G*1.5,cfg.mass*G*1.5);b.addTorque(mul(axis,assist),true);b.addTorque(v(0,-I.y*(.18+1.2*(1-Math.abs(steerInput)))*av.y,0),true);b.addTorque(mul(r,-I.x*1.8*dot(av,r)),true)}
 rapierSyncAgents();rapierWorld.timestep=dt;rapierWorld.step();rapierReadAgents();b.resetForces(true);b.resetTorques(true);readRapierBike(c,b,lv,dt);c.slip=(Math.abs(wheel[0].slip)+Math.abs(wheel[1].slip))/2;c.hit=Math.max(0,c.hit-dt);
 const contacts=[];try{if(typeof rapierWorld.contactPairsWith==='function'){for(const s of bikeShapes)rapierWorld.contactPairsWith(s.col,other=>{let touching=true;if(typeof rapierWorld.contactPair==='function'){touching=false;rapierWorld.contactPair(s.col,other,manifold=>{if(manifold.numSolverContacts()>0)touching=true})}if(!touching)return;let key;for(const [id,col] of rapierStatics){if(col.handle===other.handle){key=id;break}}if(!contacts.includes(key||'dynamic:'+other.handle))contacts.push(key||'dynamic:'+other.handle)})}}catch(e){/* diagnostic must never interrupt the solver */}if(contacts.length)c.hit=.35;
 bikeDiagnostics={supports:supports.map(s=>({load:s.load,distance:s.dist,normal:s.normal,collider:s.collider})),contacts:contacts.map(k=>k.slice(0,160)),requestedForce:dot(net,f)};
 if(throttle>.3&&Math.hypot(c.vx,c.vz)<.4){bikeStallSeconds+=dt;if(bikeStallSeconds>=.7)c.lastBikeStall={gear:c.gear,throttle,seconds:bikeStallSeconds,supports:bikeDiagnostics.supports.map(s=>s.load),contacts:[...bikeDiagnostics.contacts]}}else bikeStallSeconds=0;
 simTime+=dt;rapierSteps++;return true;
 }catch(e){dropRapier();rapierPhase='motorcycle 3D step failed';rapierUI('重機三維物理中止，已回復相容模式：'+e.message);return false}}
