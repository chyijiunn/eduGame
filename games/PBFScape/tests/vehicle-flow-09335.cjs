const {S,cross}=require('./signal-fixture-09335.cjs');
for (let cfg of [{rate:60},{rate:150},{rate:360},{rate:550}]) {
 const j=cross(cfg),s=S.create(j,{seed:417}),done=[];
 for (let t=0;t<6;t++)done.push(s.step(1020).done);
 const st=s.stats();console.log(process.argv[2],cfg,done,st.requested,st.incidents,st.signals[0].reason);
}
