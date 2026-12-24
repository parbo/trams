// Standard mapping, https://www.w3.org/TR/gamepad/#remapping
const actions=['open','close','bell','camera','out','in','brake','power',
  'map','pause','centre','emergency','secure','quick','lever','enter'] as const;
type Action=typeof actions[number];
const scale=(value:number,dead:number)=>Math.sign(value)*Math.max(0,Math.min(1,(Math.abs(value)-dead)/(1-dead)));

export function axes(pad:Gamepad){
  const [x,y,,right]=pad.axes;
  const radius=Math.hypot(x,y);
  const rate=radius?scale(radius,.16)**2/radius:0;
  const stick=scale(-right,.14);
  const brake=Math.max(-stick,scale(pad.buttons[6].value,.045));
  const power=Math.max(stick,scale(pad.buttons[7].value,.045));
  return {x:x*rate,y:y*rate,drive:brake>0?-brake:power,walk:stick,brake,power};
}

export function drivePreview(input:ReturnType<typeof axes>,emergency:boolean){
  const percent=(n:number)=>Math.round(n*100)+'%';
  const result=emergency?'Emergency brake':input.brake>0?'Brake':input.power>0?'Power':'Neutral';
  return 'Power '+percent(input.power)+' · Brake '+percent(input.brake)+' → '+result;
}

export class Controller {
  private index=-1;
  private id='';
  private previous=0;
  private ready=false;
  private driving=false;
  private blocked=false;
  interlock(){
    this.blocked=true;
    this.driving=false;
  }
  private used=false;
  status='Press a controller button to connect';
  preview?:string;
  reset(){
    this.ready=false;
    this.driving=false;
  }
  disconnect(index:number){
    if(index<0||index!==this.index)return false;
    const active=this.used;
    this.reset();
    this.index=-1;
    this.id='';
    this.used=false;
    this.blocked=false;
    this.previous=0;
    this.preview=undefined;
    this.status='Controller disconnected';
    return active;
  }
  poll(pads:readonly (Gamepad|null)[],preview=false,wipersAvailable=false){
    this.preview=undefined;
    const supported=(p:Gamepad|null):p is Gamepad=>!!p?.connected&&p.mapping==='standard'&&
      p.buttons.length>=16&&p.axes.length>=4;
    const old=pads[this.index];
    if(this.index!==-1&&(!supported(old)||old.id!==this.id)){
      if(this.disconnect(this.index))return {disconnected:true} as const;
    }
    const pad=supported(old)?old:pads.find(supported);
    if(!pad){
      this.status=pads.some(p=>p?.connected)?'Controller needs a standard browser mapping':'Press a controller button to connect';
      return;
    }
    const input=axes(pad);
    if(preview)this.preview=drivePreview(input,pad.buttons[11].pressed);
    const mask=actions.reduce((m,_,i)=>pad.buttons[i].pressed?m|(1<<i):m,0);
    if(this.index===-1){
      this.index=pad.index;
      this.id=pad.id;
      this.previous=mask;
    }
    const down=mask&~this.previous,up=this.previous&~mask;
    this.previous=mask;
    // Connecting, restarting or leaving a dialog with a trigger held must
    // never start the tram. An idle pad must also leave keyboard brakes alone.
    if(!this.ready){
      this.ready=!mask&&!input.drive;
      this.status=this.ready?'Controller connected':'Centre the right stick and release buttons and triggers';
      return;
    }
    if(input.x||input.y||input.drive||mask)this.used=true;
    if(!input.drive)this.blocked=false;
    const drive=!this.blocked&&(input.drive||this.driving)?input.drive:undefined;
    this.driving=!!drive;
    const test=(bits:number,action:Action)=>!!(bits&(1<<actions.indexOf(action)));
    const left=test(down,'lever')&&!test(mask,'secure')&&!test(mask,'quick');
    return {disconnected:false,...input,drive,
      cycleWipers:left&&wipersAvailable,
      useLever:left&&!wipersAvailable,
      held:(action:Action)=>test(mask,action),
      pressed:(action:Action)=>test(down,action),
      released:(action:Action)=>test(up,action)} as const;
  }
}
