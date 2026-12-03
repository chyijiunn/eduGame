'use strict';
// Educational environment: local simulated clock, not astronomical or live weather data.
const envKey='sim_drive-environment-v1';
let env={hour:12,cycle:false,fog:false,lights:'auto',volume:0.55};
try{const s=JSON.parse(localStorage.getItem(envKey)||'{}');if(Number.isFinite(s.hour))env.hour=clamp(s.hour,0,23.99);if(typeof s.cycle==='boolean')env.cycle=s.cycle;if(typeof s.fog==='boolean')env.fog=s.fog;if(['auto','on','off'].includes(s.lights))env.lights=s.lights;if(Number.isFinite(s.volume))env.volume=clamp(s.volume,0,1)}catch{}
function saveEnvironment(){try{localStorage.setItem(envKey,JSON.stringify(env))}catch{}}
function environmentStep(dt){if(env.cycle)env.hour=(env.hour+dt/30)%24}
function daylight(){return clamp((Math.sin((env.hour-6)*Math.PI/12)+.12)/.60,0,1)}
function isRaining(){return cfg.weather<.99}
function headlights(){return env.lights==='on'||(env.lights==='auto'&&(daylight()<.55||isRaining()||env.fog))}
function weatherFactor(name,x,z,checkMarks=true){if(!isRaining())return 1;let f=cfg.weather; if(/草地|路外/.test(name))f*=.86;else if(/砂石|未鋪面/.test(name))f*=.91;else if(/水泥|鋪石|人行道|路緣/.test(name))f*=.88; if(checkMarks&&scene.kind==='city'&&scene.markGrid){let marks=scene.markGrid.get(`${Math.floor(x/32)},${Math.floor(z/32)}`)||[];if(marks.some(m=>segDist(x,z,m.a,m.b)<=m.w/2))f*=.72}return f}
function clockText(){let m=Math.floor(env.hour*60);return `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`}
function environmentHUD(){const t=clockText();$('envClock').textContent=t+' · '+(isRaining()?'雨天':'晴天')+(env.fog?'／霧':'');$('envHourText').textContent=t;$('envHour').value=String(env.hour);$('envGrip').textContent=`目前地面抓地係數 μ ${terrain(car.x,car.z).mu.toFixed(2)} · 車燈${headlights()?'開':'關'}`;}
function setupEnvironment(){for(const [id,k] of [['envCycle','cycle'],['envFog','fog']]){let el=$(id);el.checked=env[k];el.onchange=()=>{env[k]=el.checked;if(k==='fog')invalidateRace();saveEnvironment();environmentHUD()}}let h=$('envHour');h.value=env.hour;h.oninput=()=>{env.hour=+h.value;env.cycle=false;$('envCycle').checked=false;saveEnvironment();environmentHUD()};$('envLights').value=env.lights;$('envLights').onchange=e=>{env.lights=e.target.value;saveEnvironment();environmentHUD()};$('audioVolume').value=env.volume;$('audioVolume').oninput=e=>{env.volume=+e.target.value;saveEnvironment()};let previous=$('weather').onchange;$('weather').onchange=e=>{previous(e);environmentHUD()};environmentHUD()}
