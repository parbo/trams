// Mechanical effects from filtered noise and speed-dependent motor vibration.
export class TramAudio {
  private ctx?: AudioContext;
  private master!: GainNode;
  private motor!: OscillatorNode;
  private traction!: GainNode;
  private roll!: GainNode;
  private flange!: GainNode;
  private air!: GainNode;
  private city!: GainNode;
  private tyres:GainNode[]=[];
  private previous='closed';
  private stop=-1;
  private voices:AudioBufferSourceNode[]=[];
  private prefix?:AudioBuffer;
  private sequence=0;
  enabled=false;

  private setup(){
    const c=this.ctx=new AudioContext();
    this.master=c.createGain();
    this.master.gain.value=0;
    this.master.connect(c.destination);
    const layer=(node:AudioNode,output:AudioNode=this.master)=>{
      const gain=c.createGain();
      gain.gain.value=0;
      node.connect(gain).connect(output);
      return gain;
    };
    this.motor=c.createOscillator();
    this.motor.type='triangle';
    this.traction=layer(this.motor);
    this.motor.start();
    const noise=c.createBuffer(1,c.sampleRate*4,c.sampleRate);
    const samples=noise.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    const filtered=(hz:number,q:number,output?:AudioNode)=>{
      const source=c.createBufferSource(),filter=c.createBiquadFilter();
      source.buffer=noise;
      source.loop=true;
      filter.type='bandpass';
      filter.frequency.value=hz;
      filter.Q.value=q;
      source.connect(filter);
      source.start(0,Math.random()*3);
      return layer(filter,output);
    };
    this.roll=filtered(230,1.3);
    this.flange=filtered(2100,38);
    this.city=filtered(420,.45);
    this.tyres=[-.85,.85].map(side=>{
      const pan=c.createStereoPanner();
      pan.pan.value=side;
      pan.connect(this.master);
      return filtered(920,.72,pan);
    });
    this.air=filtered(3600,.8);
  }

  private bellTimer?:number;
  ringing=false;

  bell(held:boolean){
    if(held===this.ringing)return;
    this.ringing=held;
    window.clearInterval(this.bellTimer);
    if(!held)return;
    const strike=()=>{
      const c=this.ctx;
      if(!this.enabled||!c)return;
      const now=c.currentTime;
      // Short hammer impact followed by independently decaying metal resonances.
      for(const [hz,level,decay] of [[325,.22,.022],[1073,.19,.86],[1791,.105,.63],[2943,.059,.36],[4325,.032,.17]]){
        const mode=c.createOscillator(),gain=c.createGain();
        mode.frequency.value=hz;
        if(decay<.03)mode.type='square';
        gain.gain.setValueAtTime(level,now);
        gain.gain.exponentialRampToValueAtTime(.0001,now+decay);
        mode.connect(gain).connect(this.master);
        mode.start(now);
        mode.stop(now+decay);
      }
    };
    strike();
    this.bellTimer=window.setInterval(strike,210);
  }

  toggle(){
    if(!this.ctx)this.setup();
    if(this.enabled)this.silence();
    else {
      this.stop=-1;
      void this.ctx!.resume();
    }
    this.enabled=!this.enabled;
    return this.enabled;
  }

  silence(){
    if(this.ctx)this.master.gain.setTargetAtTime(0,this.ctx.currentTime,.015);
    this.cancelSpeech();
  }

  private cancelSpeech(){
    this.sequence++;
    for(const voice of this.voices)voice.stop();
    this.voices=[];
  }

  private async announce(c:AudioContext,name:string,upcoming:boolean){
    this.cancelSpeech();
    const sequence=this.sequence;
    const load=async (clip:string)=>{
      const response=await fetch('/sv/'+encodeURIComponent(clip)+'.mp3');
      if(!response.ok)throw Error(response.statusText);
      return c.decodeAudioData(await response.arrayBuffer());
    };
    try{
      const [stop,prefix]=await Promise.all([load(name),upcoming?
        this.prefix??load('next').catch(()=>undefined):undefined]);
      if(sequence!==this.sequence)return;
      if(prefix)this.prefix=prefix;
      let when=c.currentTime;
      for(const buffer of prefix?[prefix,stop]:[stop]){
        const voice=c.createBufferSource();
        this.voices.push(voice);
        voice.buffer=buffer;
        voice.connect(this.master);
        voice.start(when);
        when+=buffer.duration;
      }
    }catch(error){console.warn('Stop announcement unavailable',name,error)}
  }

  reset(){
    this.silence();
    this.previous='closed';
    this.stop=-1;
  }

  update(speed:number,power:number,bend:number,doors:string,index:number,name:string,outside:boolean,
         roadNoise:readonly [number,number]){
    const c=this.ctx;
    if(!this.enabled||!c)return;
    const now=c.currentTime;
    const level=(node:GainNode,value:number)=>node.gain.setTargetAtTime(value,now,.055);
    level(this.master,outside?.55:.38);
    const moving=Math.min(1,speed/12);
    this.motor.frequency.setTargetAtTime(38+speed*12,now,.07);
    level(this.traction,Math.min(1,speed)*(.018+.07*Math.max(0,power)));
    level(this.roll,.34*moving);
    level(this.flange,Math.min(1,bend*4)*moving*.22);
    level(this.city,outside?.05:.022);
    const exposure=outside?.26:doors==='closed'?.085:.18;
    this.tyres.forEach((gain,i)=>level(gain,roadNoise[i]*exposure));
    level(this.air,doors==='closing'||doors==='opening'?.16:0);
    if(doors==='closing'&&this.previous!=='closing'){
      // Single warning buzzer at the start of door travel.
      const buzzer=c.createOscillator(),gain=c.createGain();
      buzzer.frequency.value=865;
      gain.gain.setValueAtTime(.065,now);
      gain.gain.exponentialRampToValueAtTime(.0001,now+.45);
      buzzer.connect(gain).connect(this.master);
      buzzer.start(now);
      buzzer.stop(now+.46);
    }
    this.previous=doors;
    if(index!==this.stop&&name){
      this.stop=index;
      // Stop zero is the selected departure platform, even for chapter starts.
      void this.announce(c,name,index>0);
    }
  }
}
