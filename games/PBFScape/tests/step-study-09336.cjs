'use strict';
// Controlled sensitivity experiment. Only temporary, local copies of the
// simulation module use smaller time steps. The shipped runtime stays at 0.1 s.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const root=path.join(__dirname,'..'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'crux-step-'));
try {
  fs.cpSync(path.join(root,'junction'),path.join(temp,'junction'),{recursive:true});
  const file=path.join(temp,'junction/simulation.js');
  const source=fs.readFileSync(file,'utf8');
  assert.equal(source.split('const DT=.1,').length,2);
  for(const dt of [.1,.05,.025]){
    fs.writeFileSync(file,source.replace('const DT=.1,','const DT='+dt+','));
    const result=spawnSync(process.execPath,[path.join(__dirname,'crossing-geometry-09336.cjs'),
      temp,'417','split','crossing','fixed'],{encoding:'utf8',env:{...process.env,
        SIM_SECONDS:'240',PEDS:'6',CARS:'1',TRACE:'1',ANGLE:'0',DEDICATED:'0',REPORT_ONLY:'1'}});
    assert.equal(result.status,0,result.stderr);
    const row=JSON.parse(result.stdout);
    const seconds=row.walkers.filter(w=>w.exit&&w.body).map(w=>(w.exit-w.body)*dt);
    row.dt=dt;
    row.meanBodySeconds=seconds.length?+(seconds.reduce((a,b)=>a+b,0)/seconds.length).toFixed(4):null;
    row.maxBodySeconds=seconds.length?+Math.max(...seconds).toFixed(4):null;
    delete row.walkers;
    console.log(JSON.stringify(row));
    if(row.failures.length)process.exitCode=1;
  }
}finally{fs.rmSync(temp,{recursive:true,force:true})}
