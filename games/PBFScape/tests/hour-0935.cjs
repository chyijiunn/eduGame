'use strict';
// node tests/hour-0935.cjs ../v8  or  node tests/hour-0935.cjs .
const {defaults,sets,measure}=require('./cross-study-0935.cjs');
const input={...defaults,...sets.standard,count:200,cars:28,duration:3300,seconds:3600};
delete input.seeds;
const row=measure(24051,input);
console.log(JSON.stringify({version:global.PBFCruxVersion.version,node:process.version,dt:.1,input,...row},null,2));
