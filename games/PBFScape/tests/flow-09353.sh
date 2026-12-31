#!/usr/bin/env bash
# Run at project root, pass v0.935.2 directory and evidence directory.
set -eu
mkdir -p "$2"
collect() {
 for params in '417 24' '417 48' '732 48' '1031 48' '417 96' '732 96' '1031 96' '417 144'; do
   node tests/traffic-09352.cjs "$1" permissive "$2" mpc $params "$3"
 done
 for params in '417 48' '417 96'; do
   node tests/traffic-09352.cjs "$1" permissive "$2" maxpressure $params "$3"
 done
}
for width in original wide;do
 collect "$1" "$width" --baseline >"$2/before-$width.jsonl" & a=$!
 collect . "$width" --check >"$2/after-$width.jsonl" & b=$!
 wait "$a"
 wait "$b"
done
node - "$2" <<'JS'
const fs=require('node:fs'),assert=require('node:assert/strict');
for(const w of ['original','wide']){
 const [old,now]=['before','after'].map(k=>fs.readFileSync(process.argv[2]+'/'+k+'-'+w+'.jsonl','utf8').trim().split('\n').map(JSON.parse));
 for(const data of [old,now])assert.equal(data.length,10);
 for(const [i,x] of now.entries()){
  const y=old[i];
  for(const k of ['mode','width','seed','requested'])assert.equal(x[k],y[k]);
  y.order.forEach((list,k)=>assert.deepEqual(list,x.order[k].slice(0,list.length)));
  console.log(w,x.mode,x.seed,x.requested,y.done,x.done,y.longestContinuousStop,x.longestContinuousStop,y.stopVehicleSeconds,x.stopVehicleSeconds);
 }
}
JS
