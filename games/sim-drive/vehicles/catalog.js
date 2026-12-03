'use strict';
// Generic educational vehicle archetypes, not measured specifications of actual brands.
// SI units: m, kg, N, N m. Sedan geometry/coefficients preserve v0.5 defaults.
const vehicleCatalog={
 sedan:{name:'一般房車',description:'均衡操控與日常駕駛',length:4.18,width:1.75,wheelbase:2.65,track:1.54,radius:.32,rest:.28,bodyHeight:.53,cabinHeight:.52,cabinLength:2.08,cabinOffset:-.32,dragArea:.69,brakeFront:1400,brakeRear:850,handBrake:2400,rotInertia:1.7,steer:.53,finalDrive:3.9,ratios:[3.54,2.13,1.36,1.03,.82,.68],color:'#b94336',tune:{mass:1350,torque:245,mu:1,spring:33000,damper:3600,cg:.53,drive:'RWD'}},
 sport:{name:'跑車',description:'低重心、較硬懸吊與高扭力',length:4.45,width:1.91,wheelbase:2.72,track:1.66,radius:.34,rest:.22,bodyHeight:.43,cabinHeight:.38,cabinLength:1.78,cabinOffset:-.40,dragArea:.63,brakeFront:2200,brakeRear:1350,handBrake:2800,rotInertia:2.1,steer:.51,finalDrive:4.1,ratios:[3.23,2.19,1.63,1.29,1.03,.85],color:'#e8ae3d',tune:{mass:1180,torque:420,mu:1.15,spring:48000,damper:4600,cg:.42,drive:'RWD'}},
 suv:{name:'休旅車',description:'較高重心、大輪胎與較長懸吊',length:4.75,width:1.94,wheelbase:2.85,track:1.69,radius:.39,rest:.34,bodyHeight:.70,cabinHeight:.75,cabinLength:2.85,cabinOffset:-.40,dragArea:.92,brakeFront:1900,brakeRear:1250,handBrake:3000,rotInertia:2.8,steer:.55,finalDrive:4.2,ratios:[3.75,2.25,1.52,1.15,.89,.72],color:'#4d829f',tune:{mass:1950,torque:340,mu:.95,spring:39000,damper:4800,cg:.75,drive:'AWD'}},
 truck:{name:'小型卡車',description:'雙軸四輪貨車，較大質量與轉彎半徑',length:5.8,width:2.08,wheelbase:3.65,track:1.80,radius:.43,rest:.35,bodyHeight:.65,cabinHeight:1.15,cabinLength:1.75,cabinOffset:1.42,dragArea:1.45,brakeFront:2800,brakeRear:2400,handBrake:3500,rotInertia:4.2,steer:.48,finalDrive:4.8,ratios:[4.5,2.7,1.8,1.3,1,.80],color:'#d5d9da',tune:{mass:3200,torque:490,mu:.88,spring:72000,damper:7500,cg:.85,drive:'RWD'}}
};
const garageColors=['#b94336','#e8ae3d','#4d829f','#d5d9da','#323c45','#6a8b6c'];
