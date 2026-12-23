export type Mode='auto'|'high'|'balanced'|'low';

// Each step reduces fill cost before dropping another effect. Keep the
// drawing buffer bounded on high-DPI phones and large desktop displays.
export const levels=[
  {name:'Low',pixels:900000,scale:.82,temporal:false,shadows:false,reflections:false},
  {name:'Balanced',pixels:1100000,scale:.8,temporal:true,shadows:false,reflections:false},
  {name:'Balanced',pixels:1640000,scale:1,temporal:true,shadows:false,reflections:false},
  {name:'High',pixels:1800000,scale:.85,temporal:true,shadows:true,reflections:true},
  {name:'High',pixels:3000000,scale:1,temporal:true,shadows:true,reflections:true},
];
export class RenderBudget {
  mode:Mode='auto';
  level:number;
  private initial:number;
  private time=0;
  private count=0;
  private slow=0;
  private fast=0;
  private cooldown=0;
  readonly supported:boolean;
  constructor(supported:boolean,limited:boolean){
    this.supported=supported;
    this.initial=this.level=supported?(limited?1:4):0;
  }
  get settings(){return levels[this.level]}
  ratio(width:number,height:number,dpr:number){
    const limit=Math.sqrt(this.settings.pixels/Math.max(1,width*height));
    return Math.min(limit,Math.min(1.75,dpr)*this.settings.scale);
  }
  choose(mode:Mode){
    this.mode=mode;
    this.level=!this.supported||mode==='low'?0:mode==='high'?4:mode==='balanced'?2:this.initial;
    this.time=this.count=this.slow=this.fast=0;
    this.cooldown=0;
  }
  sample(dt:number){
    if(!this.supported||this.mode!=='auto'||dt<=0||dt>.5)return false;
    this.cooldown=Math.max(0,this.cooldown-dt);
    this.time+=dt;
    this.count++;
    if(this.time<2)return false;
    const fps=this.count/this.time;
    this.time=this.count=0;
    this.slow=fps<48?this.slow+1:0;
    this.fast=fps>58?this.fast+1:0;
    if(this.slow>=2&&this.level>0){
      this.level--;
      this.cooldown=30;
    }else if(this.fast>=5&&!this.cooldown&&this.level<4)this.level++;
    else return false;
    this.fast=this.slow=0;
    return true;
  }
}
