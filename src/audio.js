// Quiet procedural ambience and short cues; no audio downloads or autoplay.
export class Audio {
  constructor() {this.enabled=false;this.context=null;}
  async toggle() {
    if(!this.context){
      const Context=window.AudioContext||window.webkitAudioContext;
      if(!Context)return false;
      this.context=new Context();
      this.master=this.context.createGain();this.master.gain.value=0;this.master.connect(this.context.destination);
      const length=this.context.sampleRate*3,buffer=this.context.createBuffer(1,length,this.context.sampleRate),data=buffer.getChannelData(0);
      let previous=0;
      for(let i=0;i<length;i++){previous=(previous+(Math.random()*2-1)*.02)/1.02;data[i]=previous*3;}
      this.wind=this.context.createBufferSource();this.wind.buffer=buffer;this.wind.loop=true;
      const filter=this.context.createBiquadFilter();filter.type='lowpass';filter.frequency.value=450;
      const volume=this.context.createGain();volume.gain.value=.22;
      this.wind.connect(filter);filter.connect(volume);volume.connect(this.master);this.wind.start();
    }
    await this.context.resume();
    this.enabled=!this.enabled;
    this.master.gain.setTargetAtTime(this.enabled?.45:0,this.context.currentTime,.2);
    return this.enabled;
  }
  tone(frequency,duration=.15,type='sine',volume=.15,slide=0) {
    if(!this.enabled)return;
    const c=this.context,osc=c.createOscillator(),gain=c.createGain(),now=c.currentTime;
    osc.type=type;osc.frequency.setValueAtTime(frequency,now);if(slide)osc.frequency.exponentialRampToValueAtTime(Math.max(20,frequency+slide),now+duration);
    gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(volume,now+.01);gain.gain.exponentialRampToValueAtTime(.001,now+duration);
    osc.connect(gain);gain.connect(this.master);osc.start();osc.stop(now+duration+.02);
    osc.onended=()=>{osc.disconnect();gain.disconnect();};
  }
  event(e) {
    if(e.type==='eat'){this.tone(400,.13,'sine',.1,250);setTimeout(()=>this.tone(650,.12,'sine',.08,200),80);}
    if(e.type==='bite')this.tone(130,.12,'sawtooth',.04,-90);
    if(e.type==='spit')this.tone(800,.18,'triangle',.035,-600);
    if(e.type==='pound'||e.type==='swing')this.tone(90,.35,'triangle',.24,-65);
    if(e.type==='jump')this.tone(140,.5,'sine',.08,400);
    if(e.type==='hit'||e.type==='lose')this.tone(100,.4,'sawtooth',.08,-65);
    if(e.type==='checkpoint'||e.type==='level-clear')for(let i=0;i<3;i++)setTimeout(()=>this.tone(330+i*110,.4,'sine',.1),i*130);
    if(e.type==='warning')this.tone(e.boss?85:160,.35,'triangle',.08,-20);
    if(e.type==='eruption')this.tone(45,2,'sawtooth',.06,90);
    if(e.type==='win')for(let i=0;i<5;i++)setTimeout(()=>this.tone([330,440,550,660,880][i],.7,'sine',.1),i*180);
  }
  destroy(){this.enabled=false;this.wind?.stop();this.context?.close();}
}
