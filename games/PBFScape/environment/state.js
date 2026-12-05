'use strict';
// Educational environment: local simulated clock, not astronomical or live weather data.
const envKey='sim_drive-environment-v1';
let env={hour:12,cycle:false,fog:false,lights:'auto',volume:0.55,weatherMode:null,fogMode:null};
try{const s=JSON.parse(localStorage.getItem(envKey)||'{}');if(Number.isFinite(s.hour))env.hour=clamp(s.hour,0,23.99);if(typeof s.cycle==='boolean')env.cycle=s.cycle;if(typeof s.fog==='boolean')env.fog=s.fog;if(['1','0.58','auto'].includes(s.weatherMode))env.weatherMode=s.weatherMode;if(['on','off','random'].includes(s.fogMode))env.fogMode=s.fogMode;if(['auto','on','off'].includes(s.lights))env.lights=s.lights;if(Number.isFinite(s.volume))env.volume=clamp(s.volume,0,1)}catch{}
function saveEnvironment(){try{localStorage.setItem(envKey,JSON.stringify(env))}catch{}}
let randomWeatherClock=0,randomFogClock=0;
function environmentStep(dt){if(env.cycle)env.hour=(env.hour+dt/30)%24;if(typeof raceState!=='undefined'&&raceState.status!=='free')return;if(env.weatherMode==='auto'&&(randomWeatherClock+=dt)>=60){randomWeatherClock=0;cfg.weather=Math.random()<.3?.58:1;save();saveEnvironment()}if(env.fogMode==='random'&&(randomFogClock+=dt)>=60){randomFogClock=0;env.fog=Math.random()<.3;$('envFog').checked=env.fog;saveEnvironment()}}

function daylight(){return clamp((Math.sin((env.hour-6)*Math.PI/12)+.12)/.60,0,1)}
function isRaining(){return cfg.weather<.99}
function headlights(){return env.lights==='on'||(env.lights==='auto'&&(daylight()<.55||isRaining()||env.fog))}
function weatherFactor(name,x,z,checkMarks=true){if(!isRaining())return 1;let f=cfg.weather; if(/草地|路外/.test(name))f*=.86;else if(/砂石|未鋪面/.test(name))f*=.91;else if(/水泥|鋪石|人行道|路緣/.test(name))f*=.88; if(checkMarks&&scene.kind==='city'&&scene.markGrid){let marks=scene.markGrid.get(`${Math.floor(x/32)},${Math.floor(z/32)}`)||[];if(marks.some(m=>segDist(x,z,m.a,m.b)<=m.w/2))f*=.72}return f}
function clockText(){let m=Math.floor(env.hour*60);return `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`}
function environmentHUD(){const t=clockText();$('envClock').textContent=t+' · '+(isRaining()?'雨天':'晴天')+(env.fog?'／霧':'');$('envHourText').textContent=t;$('envHour').value=String(env.hour);$('envGrip').textContent=`目前地面抓地係數 μ ${terrain(car.x,car.z).mu.toFixed(2)} · 車燈${headlights()?'開':'關'}`;}
function setupEnvironment(){
 env.weatherMode=env.weatherMode||String(cfg.weather);env.fogMode=env.fogMode||(env.fog?'on':'off');
 if(env.weatherMode!=='auto')cfg.weather=+env.weatherMode;if(env.fogMode!=='random')env.fog=env.fogMode==='on';
 $('envCycle').checked=env.cycle;$('envCycle').onchange=()=>{env.cycle=$('envCycle').checked;saveEnvironment();environmentHUD()};
 $('envFog').checked=env.fog;$('envFogMode').value=env.fogMode;
 function fogMode(mode){env.fogMode=mode;env.fog=mode==='on'||(mode==='random'&&Math.random()<.3);$('envFog').checked=env.fog;$('envFogMode').value=mode;randomFogClock=0;invalidateRace();saveEnvironment();environmentHUD()}
 $('envFogMode').onchange=e=>fogMode(e.target.value);$('envFog').onchange=e=>fogMode(e.target.checked?'on':'off');
 let h=$('envHour');h.value=env.hour;h.oninput=()=>{env.hour=+h.value;env.cycle=false;$('envCycle').checked=false;saveEnvironment();environmentHUD()};$('envLights').value=env.lights;$('envLights').onchange=e=>{env.lights=e.target.value;saveEnvironment();environmentHUD()};$('audioVolume').value=env.volume;$('audioVolume').oninput=e=>{env.volume=+e.target.value;saveEnvironment()};
 $('weather').value=env.weatherMode;$('weather').onchange=e=>{env.weatherMode=e.target.value;cfg.weather=env.weatherMode==='auto'?(Math.random()<.3?.58:1):+env.weatherMode;randomWeatherClock=0;tuningChanged();saveEnvironment();environmentHUD()};save();saveEnvironment();environmentHUD()}
