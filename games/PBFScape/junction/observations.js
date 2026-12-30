/* Read-only scene annotations. Projection and picking use the same CSS pixel coordinates. */
(function(root){
'use strict';
const compass=['北','東北','東','東南','南','西南','西','西北'];
const bearing=yaw=>Number.isFinite(yaw)?compass[(Math.round(yaw*4/Math.PI)%8+8)%8]:'';
function source(g){return bearing(g.faceYaw??(g.approachYaw+Math.PI))}
function offset(q,yaw,d){
  return {...q,x:q.x+d*Math.sin(yaw),z:q.z+d*Math.cos(yaw)};
}
function front(p,q,yaw){
  return Number.isFinite(yaw)&&p(offset(q,yaw,1)).depth<p(q).depth-1e-5;
}
// One arrow per ingress lane, ending upstream of its actual, editable stop bar.
// The arrow expresses approach, never permission to go straight.
function approach(p,sl,lane){
  if(!sl.center||!lane?.points?.length)return null;
  const end=p(sl.center),start=p(lane.points[0]);
  const tip=p(offset(sl.center,lane.yaw,1)),dx=tip.x-end.x,dy=tip.y-end.y;
  const scale=Math.hypot(dx,dy);
  if(scale<1e-6)return null;
  const ux=dx/scale,uy=dy/scale;
  const length=Math.min((end.x-start.x)*ux+(end.y-start.y)*uy-4,Math.max(12,Math.min(28,scale*2.8)));
  if(length<7)return null;
  const at=d=>({x:end.x-ux*d,y:end.y-uy*d});
  return {a:at(length+3),b:at(3),stop:end,laneId:sl.laneId};
}
function segment(x,y,a,b){
  const dx=b.x-a.x,dy=b.y-a.y;
  const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1)));
  return Math.hypot(x-a.x-t*dx,y-a.y-t*dy);
}
const short={
  '行人號誌等待':'等行人綠燈','綠燈剩餘時間不足':'等下次綠燈',
  '穿越等待（來車）':'讓車先通過','穿越道會車等待':'等對向通過',
  '穿越道出口等待':'等出口淨空','穿越道出口保留':'讓出通道',
  '穿越道入口排隊':'入口合流','穿越道出口空間不足':'出口空間不足',
  '區域邊界／無安全路徑':'路徑受阻','障礙物／車輛避讓':'避讓障礙',
  '行人排隊':'等前方行人','跟隨前方行人':'跟隨前方行人','行人避碰':'行人避讓'
};
const following=a=>['行人排隊','跟隨前方行人'].includes(a.blockReason);
const waiting=a=>a?.metric==='pedestrian'&&!a.fallen&&a.speed<.2;
function passage(a){
  const runs=a.route?.passages||[];
  return runs.find(w=>w.members.some(l=>l.id===a.waitingCrossing))||
    a.walkPass||runs.find(w=>w.exit>a.progress+.001);
}
function explain(a,index,memo){
  let head=a,seen=new Set(),loop=false;
  while(following(head)){
    // A long line shares one blocker chain. Only reuse this frame's answers.
    const known=memo?.get(head.id);
    if(known){
      for(const id of seen)memo.set(id,known);
      return known;
    }
    seen.add(head.id);
    const ahead=index.get(head.blockerId);
    if(!waiting(ahead))break;
    if(seen.has(ahead.id)){loop=true;break}
    head=ahead;
  }
  const w=passage(head),link=w?.members.find(l=>l.id===head.waitingCrossing)||w?.link;
  const reason=head.blockReason||'低速移動';
  let label=loop?'行人互等':short[reason]||reason;
  if(String(head.blockerId).startsWith('pole:'))label='避讓燈桿';
  const result={head,reason,label,loop,linkId:link?.id??head.waitingCrossing,link,passage:w};
  if(memo&&!loop){
    memo.set(head.id,result);
    for(const id of seen)memo.set(id,result);
  }
  return result;
}
function queues(agents){
  const index=new Map(agents.map(a=>[a.id,a])),memo=new Map(),out=[];
  for(const a of agents){
    if(!waiting(a)||!(a.queueSeconds>=1-1e-6))continue;
    const obs=explain(a,index,memo),h=obs.head,w=obs.passage;
    // Never combine two sides of one zebra or unrelated people on adjacent streets.
    const group=out.find(g=>g.head===h||(
      g.linkId!=null&&g.linkId===obs.linkId&&g.label===obs.label&&
      g.passage&&w&&Math.cos(g.passage.yaw-w.yaw)>.95&&
      Math.hypot(g.head.pose.x-h.pose.x,g.head.pose.z-h.pose.z)<3));
    if(group)group.ids.push(a.id);
    else out.push({...obs,ids:[a.id]});
  }
  return out.sort((a,b)=>b.ids.length-a.ids.length||a.head.id-b.head.id);
}
const contains=(r,x,y,pad=0)=>x>=r.x-pad&&x<=r.x+r.w+pad&&y>=r.y-pad&&y<=r.y+r.h+pad;
function layout(width,height){
  const boxes=[];
  const avoid=(q,r)=>boxes.push({x:q.x-r,y:q.y-r,w:2*r,h:2*r});
  function place(q,w,h,side,above){
    if(q.x<0||q.y<0||q.x>width||q.y>height)return null;
    for(let step of [0,1,2,3,4]){
      for(let sy of [above,-above])for(let sx of [side,-side]){
        const x=Math.round(q.x+(sx>0?12:-w-12));
        const y=Math.round(q.y+(sy>0?-4:h*-1+4)+sy*step*(h+3));
        if(x<4||x+w>width-4||y<4||y+h>height-4)continue;
        if(boxes.some(b=>b.x<x+w+3&&b.y<y+h+3&&b.x+b.w>x-3&&b.y+b.h>y-3))continue;
        const r={x,y,w,h};boxes.push(r);return r;
      }
    }
    return null;
  }
  return {avoid,place};
}
const api={source,front,approach,segment,queues,explain,layout,contains,bearing};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.CruxObservations=api;
})(globalThis);
