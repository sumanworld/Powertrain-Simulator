'use strict';
const RATIOS=[0,14.930,11.673,9.024,7.056,5.628,4.400,3.393,2.653,2.051,1.604,1.279,1];
const MODEL={finalDrive:2.611,radius:.505,efficiency:.9};

function fullTorque(r){const p=[[600,850],[800,1550],[1100,2200],[1300,2200],[1600,330*9549.296586/1600],[2000,1300]];for(let i=1;i<p.length;i++)if(r<=p[i][0])return p[i-1][1]+(p[i][1]-p[i-1][1])*(r-p[i-1][0])/(p[i][0]-p[i-1][0]);return 1300}

const ease=u=>u*u*(3-2*u),limit=(v,a,b)=>Math.max(a,Math.min(b,v));
// Longitudinal teaching model. Constants and controller are disclosed in Research.
// SI units internally: rad/s, m/s, N, Nm, kg, seconds. No OEM calibration implied.
const DRIVE_PHASES=[['Unload',.18],['Release',.16],['Neutral',.12],['Match speeds',.38],['Select gear',.12],['Re-engage',.26],['Restore torque',.20]];
class DriveSim {
 constructor(){this.reset()}
 reset(){Object.assign(this,{v:0,w:600*Math.PI/30,gear:2,range:'D',direction:1,throttle:0,brake:0,mass:18000,grade:0,engineBrake:false,shiftStretch:2,rate:1,fuel:0,tc:0,te:0,clamp:0,input:0,accel:0,heat:0,energy:0,time:0,lastShift:-10,job:null,events:[],reason:'Ready in D. Raise the accelerator to begin a controlled clutch launch.',locked:false,force:0,road:0,brakeForce:0,up:1350,down:850,trace:[],sampleT:0,auto:true,launched:false});}
 ratio(g=this.gear){return g<0?-RATIOS[-g]:RATIOS[g]}
 output(){return this.v/MODEL.radius*MODEL.finalDrive*30/Math.PI*this.direction}
 rpm(){return this.w*30/Math.PI}
 target(g){return Math.abs(this.output()*this.ratio(g))}
 log(text){this.events.unshift({time:this.time,text});this.events=this.events.slice(0,16)}
 setRange(r){if(!['D','N','R'].includes(r))return false;if(r!=='N'&&this.v>.15&&(r==='R'?-1:1)!==this.direction){this.notice='Direction change blocked: brake to a stop before selecting '+r+'.';this.noticeUntil=this.time+3;this.log(this.notice);return false}this.job=null;this.range=r;this.gear=r==='N'?0:r==='R'?-1:(this.v<.15?this.launchGear():this.bestGear());if(r!=='N')this.direction=r==='R'?-1:1;this.clamp=0;this.locked=false;this.lastShift=this.time;this.log('Selected '+r);return true}
 launchGear(){return this.mass>22000||this.grade>2?1:2}
 bestGear(){let g=1;for(let k=1;k<=12;k++)if(this.target(k)>=950)g=k;return g}
 resistance(){return this.mass*9.81*(.006+Math.sin(Math.atan(this.grade/100))*this.direction)+.5*1.225*6.5*this.v*this.v}
 shift(to,reason){if(this.job||this.gear<1||to<1||to>12||to===this.gear)return false;const n=this.target(to);if(n<650||n>2000){this.notice='Shift blocked: candidate '+to+' would require '+Math.round(n)+' rpm (model window 650–2,000).';this.noticeUntil=this.time+3;this.log(this.notice);return false}this.job={from:this.gear,to,t:0,phase:0,startInput:this.input,reason};this.reason=reason;this.log(this.gear+' → '+to+' · '+reason);return true}
 decide(){
  const p=this.brake>.02?0:this.throttle*limit((90-this.v*3.6)/3,0,1), rpm=this.rpm(),load=Math.max(0,this.grade)*Math.min(this.mass/18000,2);
  this.up=Math.min(1880,1350+400*p+Math.min(130,load*20));this.down=850+200*p;
  if(this.job){this.reason=this.job.reason;return}
  if(this.range==='N'){this.reason='Neutral: the engine is disconnected; road forces change vehicle speed.';return}
  if(this.v<.1&&this.range==='D'){this.gear=this.launchGear();this.launched=false;this.reason='Launch in '+this.gear+': '+(this.gear===1?'higher mass or uphill grade needs more wheel torque.':'light-load second-gear launch is assumed.');return}
  if(!this.auto){this.reason='Manual teaching mode: use − / + to request a guarded shift.';return}
  if(this.gear<1){this.reason='Reverse uses a fixed ratio; brake before changing direction.';return}
  if(this.time-this.lastShift<2.5&&rpm<1900){this.reason='Hold: 2.5 s dwell prevents immediate shift hunting.';return}
  if(!this.locked||!this.launched){this.reason='Hold: clutch is taking up drive; wait for speed matching.';return}
  const lower=this.target(this.gear-1),higher=this.target(this.gear+1);
  if(this.gear>1&&p>.92&&rpm<1350&&lower<=1900&&lower>=1100){this.shift(this.gear-1,'Kickdown: >92% accelerator; lower ratio raises engine speed into the power band.');return}
  if(this.gear>1&&rpm<this.down&&lower<=1900){this.shift(this.gear-1,(this.brake>.02?'Braking downshift':'Load downshift')+': '+Math.round(rpm)+' rpm below '+Math.round(this.down)+' rpm threshold.');return}
  if(this.gear<12&&rpm>this.up){
   const nextForce=fullTorque(higher)*Math.max(.1,p)*this.ratio(this.gear+1)*MODEL.finalDrive/MODEL.radius*MODEL.efficiency;
   if(higher<950){this.reason='Hold: next gear would fall below 950 rpm.';return}
   if(p>.15&&this.grade>0&&nextForce<this.resistance()*1.08&&rpm<1950){this.reason='Hold for hill: next gear has insufficient estimated tractive-force reserve.';return}
   this.shift(this.gear+1,'Upshift: '+Math.round(rpm)+' rpm exceeds '+Math.round(this.up)+' rpm; next gear ≈ '+Math.round(higher)+' rpm.');return
  }
  this.reason=rpm>2050?'Overspeed in this model: apply the service brake.':this.throttle>.02?'Hold gear '+this.gear+': RPM stays between the downshift and upshift thresholds.':'Coasting: fuel demand falls; road resistance slows the truck.';
 }
 step(dt){
  // Caller uses fixed <= 5 ms substeps; clutch is an implicit friction constraint.
  this.time+=dt;this.decide();let phase=-1,u=0,scale=1,cap=1,servo=false;
  if(this.job){const j=this.job;j.t+=dt;if(j.to<j.from&&this.target(j.to)>2000){j.to=j.from;j.t=0;j.reason='Downshift cancelled: rising road speed would exceed the target-RPM guard.';this.log(j.reason)}let start=0;phase=0;while(phase<6&&j.t>=start+DRIVE_PHASES[phase][1]*this.shiftStretch){start+=DRIVE_PHASES[phase][1]*this.shiftStretch;phase++}j.phase=phase;u=limit((j.t-start)/(DRIVE_PHASES[phase][1]*this.shiftStretch),0,1);u=ease(u);this.gear=phase<2?j.from:phase<4?0:j.to;scale=phase===0?1-u:phase===6?u:0;cap=phase===0?1:phase===1?1-u:phase===5?u:phase===6?1:0;servo=phase>=3&&phase<=4;
   if(phase===3)this.input+=(this.target(j.to)-this.input)*(1-Math.exp(-dt/.09));
   if(phase>=4)this.input=this.target(j.to);
  }
  let pedal=this.brake>.02?0:this.throttle;
  pedal*=limit(((this.direction<0?12:90)-this.v*3.6)/3,0,1); // Assumed fuel governor, not a brake/speed clamp.
  this.fuel+=(pedal-this.fuel)*(1-Math.exp(-dt/.30));if(this.brake>.02)this.fuel=0;
  const rpm=this.rpm(),J=4;
  let te=fullTorque(limit(rpm,600,2000))*this.fuel*scale-(40+rpm*.025)*(1-this.fuel);
  if(this.engineBrake&&pedal<.02&&this.input>650&&this.gear!==0)te-=1200*limit(rpm/2000,0,1);
  te+=limit((600-rpm)*12,0,850); // Idle governor offsets losses and recovers idle.
  if(servo)te=limit((Math.max(600,this.target(this.job.to))*Math.PI/30-this.w)*J/.12,-700,1100);
  if(rpm>2100)te=Math.min(te,-400);this.te=te;
  const rr=Math.abs(this.ratio())*MODEL.finalDrive/MODEL.radius;
  if(!this.job){
   if(this.gear===0)cap=0;
   else if(this.input>650)cap=1;
   else cap=limit((rpm-600)/240,0,1)*limit(pedal*2.2,0,1);
  }
  cap*=limit((rpm-480)/100,0,1);if(this.v<.1&&pedal<.02)cap=0;
  const capacity=2800*cap;this.clamp=cap*100;
  const resist=this.resistance(),braking=this.brake*this.mass*4;
  this.road=resist;this.brakeForce=braking;
  // Static hill hold / stopping bound prevents reverse rollback in this teaching model.
  const external=Math.min(resist+braking,this.v*this.mass/dt);
  const wf=this.w+te*dt/J,vf=this.v-external*dt/this.mass;
  const slipFree=wf-vf*rr,eta=slipFree>=0?MODEL.efficiency:1/MODEL.efficiency;
  const lockTorque=rr?slipFree/(dt*(1/J+rr*rr*eta/this.mass)):0;
  this.tc=this.gear===0?0:limit(lockTorque,-capacity,capacity);
  this.w=Math.max(0,wf-this.tc*dt/J);
  const oldV=this.v;this.v=Math.max(0,vf+this.tc*rr*eta*dt/this.mass);this.accel=(this.v-oldV)/dt;
  this.force=this.tc*rr*eta*this.direction;
  if(this.gear!==0)this.input=this.target(this.gear);else if(phase!==3)this.input*=Math.exp(-dt/.8);
  const delta=this.rpm()-this.input;this.locked=cap>0&&this.gear!==0&&Math.abs(delta)<.1;if(this.locked&&rpm>1100)this.launched=true;
  this.heat=this.gear===0||cap===0?0:Math.abs(this.tc*delta)/9549.296586;
  this.energy+=this.heat*dt;
  if(this.job&&this.job.t>=DRIVE_PHASES.reduce((a,x)=>a+x[1],0)*this.shiftStretch){this.gear=this.job.to;this.job=null;this.lastShift=this.time;this.log('Gear '+this.gear+' coupled; torque restored.');}
  if(this.v<.08&&this.brake>.02){this.v=0;if(this.job){this.job=null;this.log('Shift cancelled at stop; launch ratio reselected.')}this.gear=this.range==='D'?this.launchGear():this.range==='R'?-1:0;this.launched=false;this.locked=false;this.clamp=0;this.tc=0;this.heat=0;this.force=0;}
  this.sampleT+=dt;if(this.sampleT>=.12){this.sampleT=0;this.trace.push({t:this.time,rpm:this.rpm(),input:this.input,speed:this.v*3.6,torque:this.tc,gear:this.gear,heat:this.heat});if(this.trace.length>500)this.trace.shift()}
 }
 result(turn=0){const ratio=this.ratio(),output=this.output(),wheel=output/MODEL.finalDrive,input=this.input,delta=this.rpm()-input,transmitted=this.tc;
  return{ratio,connected:Math.abs(transmitted)>1&&this.gear!==0,torque:this.te,power:this.te*this.rpm()/9549.296586,output,wheel,speed:this.v*3.6*this.direction,wheelTorque:this.force*MODEL.radius,left:wheel*(1+turn/100),right:wheel*(1-turn/100),input,delta,capacity:2800*this.clamp/100,transmitted,heat:this.heat,clamp:this.clamp,mode:this.clamp<.01?'Open':this.locked?'Locked':'Slipping',clutchInPower:transmitted*this.rpm()/9549.296586,clutchOutPower:transmitted*input/9549.296586};
 }
 preset(name){this.reset();if(name==='hill'){this.mass=40000;this.grade=5;this.gear=1;this.throttle=.8}else if(name==='kickdown'){this.v=50/3.6;this.gear=10;this.w=this.target(10)*Math.PI/30;this.input=this.rpm();this.throttle=.35;this.fuel=.35;this.clamp=100;this.locked=true;this.launched=true;this.reason='Cruising at 50 km/h. Move the accelerator past 92% to request kickdown.'}else if(name==='braking'){this.v=80/3.6;this.gear=12;this.w=this.target(12)*Math.PI/30;this.input=this.rpm();this.clamp=100;this.locked=true;this.launched=true;this.reason='Coasting at 80 km/h. Apply the brake and observe downshifts.'}else if(name==='launch')this.throttle=.65;this.log('Scenario: '+name)}
}
// Generic isolated converter bench: speed ratio is imposed, not solved from a vehicle.
function converterResult(pumpRpm,speedRatio,lock){const sr=lock?1:limit(speedRatio,0,.98),tr=lock?1:1+1.1*Math.max(0,1-sr/.85);const pumpTorque=900;return{sr,tr,pumpRpm,turbineRpm:pumpRpm*sr,pumpTorque,turbineTorque:pumpTorque*tr,efficiency:sr*tr,heat:pumpTorque*pumpRpm/9549.296586*(1-sr*tr),locked:lock,stator:sr<.85&&!lock?'Holding reaction':'Freewheeling'};}
