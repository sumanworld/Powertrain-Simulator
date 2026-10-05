// Procedural educational diesel audio, not an OM 471 recording.
class EngineAudio {
 constructor(){this.context=null;this.enabled=false;this.volume=.3;}
 async enable(){
  if(!this.context){
   const Audio=window.AudioContext||window.webkitAudioContext;
   if(!Audio)throw new Error('Audio is not supported in this browser.');
   const c=this.context=new Audio();
   this.master=c.createGain();this.master.gain.value=0;
   const limiter=c.createDynamicsCompressor();limiter.threshold.value=-15;limiter.ratio.value=6;
   this.master.connect(limiter);limiter.connect(c.destination);
   this.engine=c.createOscillator();
   const re=new Float32Array(25),im=new Float32Array(25);
   for(let i=1;i<25;i++)im[i]=1/Math.pow(i,1.15);
   this.engine.setPeriodicWave(c.createPeriodicWave(re,im));
   this.filter=c.createBiquadFilter();this.filter.type='lowpass';this.filter.Q.value=.6;
   this.engine.connect(this.filter);this.filter.connect(this.master);this.engine.start();
   const buffer=c.createBuffer(1,c.sampleRate*2,c.sampleRate),data=buffer.getChannelData(0);
   for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
   this.noise=c.createBufferSource();this.noise.buffer=buffer;this.noise.loop=true;
   const band=c.createBiquadFilter();band.type='bandpass';band.frequency.value=950;band.Q.value=.6;
   this.rattle=c.createGain();this.rattle.gain.value=0;
   this.noise.connect(band);band.connect(this.rattle);this.rattle.connect(this.master);this.noise.start();
   this.turbo=c.createOscillator();this.turbo.type='sine';this.turboGain=c.createGain();this.turboGain.gain.value=0;
   this.turbo.connect(this.turboGain);this.turboGain.connect(this.master);this.turbo.start();
  }
  await this.context.resume();this.enabled=true;
 }
 mute(){this.enabled=false;if(this.context)this.master.gain.setTargetAtTime(0,this.context.currentTime,.035);}
 update(rpm,load,braking,active){
  if(!this.context)return;
  const c=this.context,t=c.currentTime,n=Math.max(0,Math.min(2600,Number(rpm)||0)),l=Math.max(0,Math.min(1,Number(load)||0));
  // Six cylinders / two crank revolutions = three combustion pulses per revolution.
  this.engine.frequency.setTargetAtTime(Math.max(1,n/20),t,.045);
  this.filter.frequency.setTargetAtTime(200+n*.35+l*850+(braking?350:0),t,.08);
  this.rattle.gain.setTargetAtTime(.035+l*.12+(braking?.18:0),t,.06);
  this.turbo.frequency.setTargetAtTime(550+n*.45+l*1300,t,.2);
  this.turboGain.gain.setTargetAtTime(l*l*.045,t,.2);
  this.master.gain.setTargetAtTime(this.enabled&&active&&n>0?this.volume*(.15+l*.22+(braking?.06:0)):0,t,.04);
 }
}
const engineAudio=new EngineAudio();
$('audio-toggle').onclick=async()=>{
 const button=$('audio-toggle');button.disabled=true;
 try{if(engineAudio.enabled){engineAudio.mute();}else await engineAudio.enable();
 button.textContent=engineAudio.enabled?'Mute engine sound':'Enable engine sound';button.setAttribute('aria-pressed',String(engineAudio.enabled));
 $('audio-status').textContent=engineAudio.enabled?'Sound on · follows engine RPM and load':'Sound off';
 }catch(e){$('audio-status').textContent='Could not start audio. Try enabling sound again.';}finally{button.disabled=false;}
};
$('audio-volume').oninput=()=>{engineAudio.volume=Number($('audio-volume').value)/100;$('audio-volume-value').textContent=$('audio-volume').value+'%';};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&engineAudio.context)engineAudio.master.gain.setTargetAtTime(0,engineAudio.context.currentTime,.03);});
window.addEventListener('pagehide',()=>{
 engineAudio.mute();
 $('audio-toggle').textContent='Enable engine sound';
 $('audio-toggle').setAttribute('aria-pressed','false');
 $('audio-status').textContent='Sound off';
});

