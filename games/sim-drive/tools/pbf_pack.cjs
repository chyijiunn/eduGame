'use strict';
// Reuse the exact browser tile schema; no duplicate geographic math or road IDs.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const [input,config,output]=process.argv.slice(2);
if(!input||!config||!output)throw Error('Usage: node pbf_pack.cjs raw.json config.json output-directory');
const ctx=vm.createContext({console});
for(const f of ['osm-data.js','elevation.js','tile-format.js'])vm.runInContext(fs.readFileSync(path.join(root,'maps',f),'utf8'),ctx,{filename:f});
ctx.data=JSON.parse(fs.readFileSync(input,'utf8'));ctx.opts=JSON.parse(fs.readFileSync(config,'utf8'));
const p=vm.runInContext(`(()=>{let p=SDTiles.pack(data,opts);if(opts.elevation){p.manifest.elevation=opts.elevation;SDTiles.validate(p.manifest)}return p})()`,ctx);
const m=p.manifest; m.provenance=ctx.opts.provenance; // OSM attribution is retained in manifest and LICENSE.txt.
const base=path.join(output,m.id);fs.mkdirSync(path.join(base,'tiles'),{recursive:true});
let total=0,max=0,nonempty=0; const write=(f,obj)=>{const s=JSON.stringify(obj);const n=Buffer.byteLength(s);fs.writeFileSync(f,s);total+=n;max=Math.max(max,n);};
for(const k of m.tiles){const t=p.tiles[k];if(t.elements.length)nonempty++;write(path.join(base,'tiles',k+'.json'),t)}
if(!nonempty||!m.stats.roadSegments)throw Error('選區沒有道路圖資，請核對座標與來源覆蓋');
write(path.join(base,'manifest.json'),m);
write(path.join(output,'catalog-entry.json'),{id:m.id,name:m.name,manifest:m.id+'/manifest.json',version:m.version});
fs.writeFileSync(path.join(base,'LICENSE.txt'),'© OpenStreetMap contributors\nODbL 1.0: https://opendatacommons.org/licenses/odbl/1-0/\nhttps://www.openstreetmap.org/copyright\nSource: '+JSON.stringify(m.provenance)+'\nDerived split data; coverage and generated attributes are estimates.\n'+(m.elevation?'Elevation: '+m.elevation.source+'\n'+m.elevation.attribution+'\n':''));
fs.writeFileSync(path.join(output,'conversion-report.json'),JSON.stringify({tiles:m.tiles.length,nonempty,jsonBytes:total,maxJsonBytes:max,stats:m.stats,features:m.features,elevation:!!m.elevation,provenance:m.provenance},null,2));
