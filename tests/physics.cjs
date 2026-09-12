'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const model=fs.readFileSync(path.join(__dirname,'../js/physics.js'),'utf8');
const context=vm.createContext({assert,console});
vm.runInContext(model+`
function advance(d,seconds,inspect=()=>{}){for(let i=0;i<Math.round(seconds/.005);i++){d.step(.005);inspect(d)}}
const d=new DriveSim(),phases=new Set(),gears=new Set();let slip=false,lock=false,oldSpeed=0,oldRpm=600;
d.throttle=.8;
advance(d,110,()=>{const c=d.result();assert(Object.values(c).filter(v=>typeof v==='number').every(Number.isFinite));assert(Math.abs(c.transmitted)<=c.capacity+1e-5);assert(Math.abs(d.v-oldSpeed)<.1);assert(Math.abs(d.rpm()-oldRpm)<40);oldSpeed=d.v;oldRpm=d.rpm();if(c.mode==='Slipping'&&c.heat>.1){slip=true;assert(Math.abs(c.clutchInPower-c.clutchOutPower-c.heat)<1e-6)}if(c.mode==='Locked'){lock=true;assert(Math.abs(c.delta)<.1)}if(d.job){phases.add(d.job.phase);if(d.job.phase>=2&&d.job.phase<=4)assert.equal(c.transmitted,0)}else gears.add(d.gear)});
assert(slip&&lock);assert.equal(phases.size,7);assert(gears.has(2)&&gears.has(12));assert(d.v*3.6>85&&d.v*3.6<90);
d.throttle=0;d.brake=.5;advance(d,40);assert.equal(d.v,0);assert.equal(d.tc,0);assert.equal(d.heat,0);assert(d.rpm()>580&&d.rpm()<620);
d.preset('kickdown');d.throttle=1;d.step(.005);assert.equal(d.job.to,9);assert(d.reason.includes('Kickdown'));
d.preset('braking');d.brake=.3;advance(d,5);assert(d.v*3.6<80);assert(d.events.some(e=>e.text.includes('downshift')));
d.preset('braking');d.throttle=1;d.brake=.4;d.step(.005);assert.equal(d.fuel,0);
d.preset('braking');d.setRange('N');advance(d,1);assert(d.v*3.6>75);assert.equal(d.tc,0);assert.equal(d.gear,0);assert.equal(d.setRange('R'),false);
d.preset('braking');advance(d,5);const coast=d.v;d.preset('braking');d.engineBrake=true;advance(d,5);assert(d.v<coast);
d.preset('hill');advance(d,120);assert(d.v>0);assert(d.rpm()>500);
d.reset();d.setRange('R');d.throttle=.7;advance(d,50);assert(d.result().speed<0);assert(d.v*3.6<12);assert(d.result().wheelTorque<0);
for(let s=0;s<=.98;s+=.01){const c=converterResult(1200,s,false);assert(c.efficiency>=0&&c.efficiency<=1);assert(c.heat>=0);assert(c.tr>=1);assert(Math.abs(c.pumpTorque*c.pumpRpm/9549.296586-c.turbineTorque*c.turbineRpm/9549.296586-c.heat)<1e-8)}
assert.equal(converterResult(1200,0,false).turbineRpm,0);assert.equal(converterResult(1200,.3,true).heat,0);assert.equal(converterResult(1200,.3,true).turbineRpm,1200);
console.log('PASS: launch/slip/lock, phase sequencing and torque interruption, speed continuity, automatic gearing, governor, braking, kickdown, coasting, direction guards, hill start, engine braking, reverse and converter power balance.');
`,context,{timeout:30000});
