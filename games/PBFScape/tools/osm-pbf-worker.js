'use strict';
importScripts('osm-pbf.js?v=092');
self.onmessage=async ({data:file})=>{
 try{let result=await SDOSMPBF.decode(file,{progress:p=>self.postMessage({type:'progress',...p})});self.postMessage({type:'done',result})}
 catch(e){self.postMessage({type:'error',message:e.message||String(e)})}
};
