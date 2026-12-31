#!/bin/bash
# From v0.935.2 root. Arguments: v0.935.1 directory, evidence output directory.
set -eu
mkdir -p "$2"
collect() {
  for params in '417 24' '417 48' '732 48' '1031 48' '417 96' '732 96' '1031 96' '417 144'; do
    node tests/traffic-09352.cjs "$1" "$2" "$3" mpc $params "$4"
  done
}
collect "$1" directional original --baseline > "$2/traffic-09351.jsonl" & a=$!
collect . permissive original --check > "$2/traffic-original.jsonl" & b=$!
collect . permissive wide --check > "$2/traffic-wide.jsonl" & c=$!
wait "$a"
wait "$b"
wait "$c"
node - "$2" <<'JS'
const fs=require('node:fs'),assert=require('node:assert/strict');
const [old,plain,wide]=['09351','original','wide'].map(key=>fs.readFileSync(process.argv[2]+'/traffic-'+key+'.jsonl','utf8').trim().split('\n').map(JSON.parse));
for(const data of [old,plain,wide])assert.equal(data.length,8);
for(const [i,x] of plain.entries()){
 assert.deepEqual(x.order,wide[i].order);
 for(const y of [old[i],wide[i]]){
  assert.equal(x.seed,y.seed);assert.equal(x.requested,y.requested);
  // Under congestion not all old-version requests necessarily enter the network.
  y.order.forEach((list,k)=>assert.deepEqual(list,x.order[k].slice(0,list.length)));
 }
 console.log(x.seed,x.requested,old[i].spawned,old[i].done,x.done,wide[i].done);
}
JS
