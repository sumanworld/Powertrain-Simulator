const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const THREE=require('../vendor/three.min.js');
class Renderer {constructor({canvas}){this.domElement=canvas;this.shadowMap={};this.ratio=1}setPixelRatio(d){this.ratio=d}getPixelRatio(){return this.ratio}setClearColor(){}setSize(w,h){this.domElement.width=Math.round(w*this.ratio);this.domElement.height=Math.round(h*this.ratio)}render(){}}
THREE.WebGLRenderer=Renderer;THREE.PMREMGenerator=class {fromScene(){return{texture:null}}dispose(){}};
const els=new Map(),ctx=new Proxy({measureText:s=>({width:s.length*6})},{get:(o,k)=>o[k]??(()=>{})});let viewport=[960,700],registered;const registrations=[];
function el(id){if(!els.has(id))els.set(id,{id,value:'',checked:false,style:{},dataset:{},parentElement:{append(){}},append(){},setAttribute(){},addEventListener(){},getBoundingClientRect:()=>({width:viewport[0],height:viewport[1],left:0,top:0}),getContext:()=>ctx,setPointerCapture(){}});return els.get(id)}
const document={addEventListener(){},body:{dataset:{}},getElementById:el,querySelectorAll:()=>[],createElement:()=>el(Math.random()),modelContext:{registerTool:t=>{registrations.push(t);if(t.name==='configure_powertrain_simulation')registered=t}}};const sandbox={THREE,document,window:{devicePixelRatio:1,addEventListener(){}},requestAnimationFrame(){},AbortController,console};vm.createContext(sandbox);for(const name of ['physics','powertrain','scene','controls','audio','main'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/'+name+'.js'),'utf8'),sandbox,{filename:name+'.js'});const run=s=>vm.runInContext(s,sandbox);

run('draw()');assert.equal(run('renderFailure'),false);
for(const view of ['clutch','engine','transmission','drivetrain','exhaust','overview','converter'])for(const cut of [true,false])for(const explode of [0,100]){run(`setView('${view}');state.cutaway=${cut};state.explode=${explode};draw()`);assert(run('(()=>{let ok=true;world.traverse(o=>{if(!o.matrixWorld.elements.every(Number.isFinite))ok=false});return ok})()'))}
run("setMode('bench');state={...initial};resetCoupling()");let locked=run('calculate()');assert.equal(locked.mode,'Locked');assert.equal(locked.heat,0);assert.equal(locked.input,1300);assert(Math.abs(locked.capacity-2800)<1e-6);
run('releaseClutch()');let open=run('calculate()');assert.equal(open.mode,'Open');assert.equal(open.transmitted,0);assert.equal(open.heat,0);assert.equal(open.output,locked.output);
run('slipDemo();draw()');let slip=run('calculate()');assert.equal(slip.mode,'Slipping');assert.equal(slip.delta,600);assert(Math.abs(slip.transmitted-840)<1e-6);assert(Math.abs(slip.clutchInPower-slip.clutchOutPower-slip.heat)<1e-8);assert(slip.wheelTorque>0);
run('state.inputRpm=1500');let over=run('calculate()');assert(over.transmitted<0);assert(over.heat>0);assert(Math.abs(over.clutchInPower-over.clutchOutPower-over.heat)<1e-8);
run('state.clamp=0');assert.equal(run('calculate().heat'),0);
run('slipDemo();stepCoupling(1)');assert(run('state.clutchEnergy')>0);run('engageClutch()');for(let i=0;i<80;i++)run('stepCoupling(.05)');assert.equal(run('calculate().mode'),'Locked');assert.equal(run('calculate().heat'),0);assert.equal(run('clutchJob'),null);
run('runShiftDemo()');const speed=run('calculate().speed');let phases=new Set();for(let i=0;i<160;i++){run('stepCoupling(.05)');assert(Math.abs(run('calculate().speed')-speed)<1e-6);let phase=run('shiftJob?.phase');if(phase!==undefined){phases.add(phase);if(phase>=2&&phase<=4)assert.equal(run('calculate().wheelTorque'),0);if(phase>=4)assert(Math.abs(run('state.inputRpm-shiftJob.target'))<1e-6)}}assert.equal(phases.size,7);assert.equal(run('shiftJob'),null);assert.equal(run('state.gear'),7);assert.equal(run('state.torqueScale'),1);assert.equal(run('calculate().mode'),'Locked');assert(Math.abs(run('state.rpm')-1500*3.393/4.4)<1e-8);
run('state.rpm=2000;state.gear=12;resetCoupling()');assert.equal(run('requestShift(-1)'),false);assert.equal(run('shiftJob'),null);
run('runShiftDemo();stepCoupling(2.5);cancelSequence();releaseClutch()');assert.equal(run('shiftJob'),null);assert.equal(run('calculate().transmitted'),0);
run('runShiftDemo();state.running=false;tick(1000)');let snap=run('[shiftJob.t,state.clutchEnergy,inputAngle]');run('tick(1080)');assert.deepEqual(run('[shiftJob.t,state.clutchEnergy,inputAngle]'),snap);
run('cancelSequence();resetCoupling();state.running=true;tick(1200);draw()');assert(run('inputAngle')>0);
assert.equal(registered.execute({rpm:1100,gear:2,view:'clutch'}).settings.view,'clutch');assert.throws(()=>registered.execute({rpm:NaN}));
viewport=[340,350];run('setView("clutch");draw();updateUI()');assert(run('glCamera.projectionMatrix.elements.every(Number.isFinite)'));
console.log('PASS: seven 3D views; cutaway/exploded geometry; locked/open/slipping clutch; zero heat when open; bidirectional friction power balance; clamp capacity; heat integration; smooth engagement; all seven shift phases; speed continuity; neutral torque interruption; target RPM matching; rejected overspeed; cancellation; pause; shared agent actions. Rendering uses a test stub, not browser GPU validation.');
// Dynamic model tests exercise sustained loads and phase transitions, not just UI labels.
run("setMode('drive');drive.reset();drive.throttle=.8");let stages=new Set(),gears=new Set(),maxSpeedStep=0,maxRpmStep=0,slipSeen=false,lockedSeen=false;
for(let i=0;i<22000;i++){
 const old=run('[drive.v,drive.rpm()]');run('drive.step(.005)');const c=run('drive.result()'),phase=run('drive.job?.phase');
 assert(Object.values(c).filter(x=>typeof x==='number').every(Number.isFinite));assert(c.heat>=0);assert(Math.abs(c.transmitted)<=c.capacity+1e-5);
 if(c.mode==='Slipping'&&c.heat>.1)slipSeen=true;if(c.mode==='Locked'){lockedSeen=true;assert(Math.abs(c.delta)<.1);assert(c.heat<.1)}
 if(phase!==undefined){stages.add(phase);if(phase>=2&&phase<=4)assert.equal(c.transmitted,0)}else gears.add(run('drive.gear'));
 maxSpeedStep=Math.max(maxSpeedStep,Math.abs(c.speed/3.6-old[0]));maxRpmStep=Math.max(maxRpmStep,Math.abs(run('drive.rpm()')-old[1]));
 if(c.heat>.1)assert(Math.abs(c.clutchInPower-c.clutchOutPower-c.heat)<1e-6);
}
assert.equal(stages.size,7);assert(slipSeen&&lockedSeen);assert(gears.has(2)&&gears.has(12));assert(run('drive.v*3.6')>85&&run('drive.v*3.6')<90);assert(maxSpeedStep<.1);assert(maxRpmStep<40);
run('drive.throttle=0;drive.brake=.5;for(let i=0;i<8000;i++)drive.step(.005)');assert.equal(run('drive.v'),0);assert.equal(run('drive.tc'),0);assert.equal(run('drive.heat'),0);assert(run('drive.rpm()')>580&&run('drive.rpm()')<620);
run("drive.preset('kickdown');drive.throttle=1;drive.step(.005)");assert.equal(run('drive.job.to'),9);assert(run('drive.reason.includes("Kickdown")'));
run("drive.preset('braking');drive.throttle=0;drive.brake=.3;for(let i=0;i<1000;i++)drive.step(.005)");assert(run('drive.v*3.6')<80);assert(run('drive.events.some(e=>e.text.includes("downshift"))'));
run("drive.preset('braking');drive.throttle=1;drive.brake=.4;drive.step(.005)");assert.equal(run('drive.fuel'),0);
run("drive.preset('braking');drive.setRange('N');drive.throttle=0;for(let i=0;i<200;i++)drive.step(.005)");assert(run('drive.v*3.6')>75);assert.equal(run('drive.tc'),0);assert.equal(run('drive.gear'),0);assert.equal(run("drive.setRange('R')"),false);
run("drive.preset('braking');drive.throttle=0;for(let i=0;i<1000;i++)drive.step(.005);var coast=drive.v;drive.preset('braking');drive.engineBrake=true;for(let i=0;i<1000;i++)drive.step(.005)");assert(run('drive.v<coast'));
run("drive.preset('hill');for(let i=0;i<24000;i++)drive.step(.005)");assert(run('drive.v')>0);assert(run('drive.rpm()')>500);assert(run('drive.events.every(e=>!e.text.includes("NaN"))'));
run("drive.reset();drive.setRange('R');drive.throttle=.7;for(let i=0;i<10000;i++)drive.step(.005)");assert(run('drive.result().speed')<0);assert(run('drive.v*3.6')<12);assert(run('drive.result().wheelTorque')<0);
for(let sr=0;sr<=.98;sr+=.01){const cv=run(`converterResult(1200,${sr},false)`);assert(cv.efficiency>=0&&cv.efficiency<=1);assert(cv.heat>=0);assert(cv.tr>=1);assert(Math.abs(cv.pumpTorque*cv.pumpRpm/9549.296586-cv.turbineTorque*cv.turbineRpm/9549.296586-cv.heat)<1e-8)}assert.equal(run('converterResult(1200,0,false).turbineRpm'),0);assert.equal(run('converterResult(1200,.3,true).heat'),0);assert.equal(run('converterResult(1200,.3,true).turbineRpm'),1200);
run("drive.reset();setView('overview');state.running=true;drive.throttle=.6;last=0;tick(3000);tick(3050);applyDriveState();updateUI()");assert(run('drive.time')>0);assert.equal(run('state.gear'),run('drive.gear'));assert.equal(run('calculate().speed'),run('drive.result().speed'));
run("setView('converter');var savedTime=drive.time;tick(3100);tick(3150)");assert.equal(run('drive.time'),run('savedTime'));assert(run('converterPumpAngle')>0);
run("setView('overview');state.running=false;tick(3200);tick(3250)");assert.equal(run('drive.time'),run('savedTime'));
const tool=registrations.find(t=>t.name==='drive_powertrain_simulation');assert(tool);assert.equal(tool.execute({accelerator:85,brake:0,scenario:'launch'}).accelerator,85);assert.throws(()=>tool.execute({accelerator:NaN}));
console.log('PASS: dynamic launch, friction capture and power balance; all seven auto-shift phases with zero torque in neutral/matching; 2nd–12th progression; speed/RPM continuity; 90 km/h fuel governor; braking stop; kickdown; brake-priority fuel cut; neutral coasting; blocked moving reversal; engine braking; loaded hill start; reverse governor; converter energy balance/stall/lock-up; driving UI integration, comparison pause, global pause and input validation.');


// Verify the animation loop passes real engine state and all silence conditions.
run('var audioCall; engineAudio.update=(...args)=>{audioCall=args}; setMode("drive");setView("overview");state.running=true;drive.throttle=.5;last=0;tick(4000)');
assert.equal(run('audioCall[0]'), run('state.rpm'));
assert.equal(run('audioCall[1]'), run('state.load/100'));
assert.equal(run('audioCall[3]'), true);
run('state.running=false;tick(4050)');assert.equal(run('audioCall[3]'), false);
run('state.running=true;setView("converter");tick(4100)');assert.equal(run('audioCall[3]'), false);
run('setView("overview");document.hidden=true;tick(4150)');assert.equal(run('audioCall[3]'), false);
run('document.hidden=false;setMode("bench");state.rpm=1500;state.load=70;state.brake=true;state.running=false;tick(4200)');
assert.equal(run('audioCall[0]'),1500);assert.equal(run('audioCall[1]'),.7);assert.equal(run('audioCall[2]'),true);
console.log('PASS: audio receives driving/bench state; pause, converter and hidden-tab gates');
