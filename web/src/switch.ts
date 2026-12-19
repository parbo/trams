import type {Pack} from './scene';

// Local metres right and ahead of the facing points. Sampled from OSM
// ways 232583555 and 376298216 in the pinned Line 2 snapshot.
export const junctions=[
  {id:'1386005645',required:'right',other:'left',
    branch:[[0,0],[0,4.12],[-.2,6.2],[-.4,7.41],[-1.08,10.99],[-1.57,14.02],[-4.32,21.09],[-5.67,24.11],[-7.84,27.76]]},
  {id:'1386002022',required:'left',other:'right',
    branch:[[0,0],[.26,7.64],[.47,13.61],[1.39,20],[1.96,23.57],[2.76,27.06],[4.38,32.17],[5.33,35.04],[6.61,38.13]]},
] as const;
type Direction='left'|'right';
export class Switch {
  site:typeof junctions[number];
  distance:number;
  failed:boolean;
  confirmed:Direction|null;
  lever:'holder'|'hand'|'socket'='holder';
  secured=false;
  outside=false;
  walked=0;
  private approach?:number;
  private door=0;
  constructor(pack:Pack,first:number,practice:boolean,seed:number){
    const site=junctions.find(j=>pack.path.some(p=>p.id===j.id));
    if(!site)throw Error('Missing Domkyrkan junction');
    this.site=site;
    this.distance=pack.path.find(p=>p.id===site.id)!.distance_m;
    this.failed=practice||((Math.imul(seed,2654435761)>>>0)%12===0);
    this.confirmed=pack.stops[first].distance_m>this.distance?site.required:site.other;
  }
  get aligned(){return this.confirmed===this.site.required}
  get limit(){return this.aligned?undefined:this.distance-8}
  get atPoints(){return this.walked>=this.distance-this.door-.4}
  get atDoor(){return this.walked<.4}
  get footPosition(){return this.door+this.walked}
  update(clock:number,front:number,walk:number,dt:number){
    if(front>=this.distance-100)this.approach??=clock;
    if(!this.failed&&this.approach!==undefined&&clock-this.approach>=1)this.confirmed=this.site.required;
    if(this.outside&&this.lever!=='socket')
      this.walked=Math.max(0,Math.min(this.distance-this.door,this.walked+walk*dt*1.65));
  }
  canRecover(front:number,speed:number,braked:boolean){
    return this.failed&&speed===0&&braked&&(!this.aligned||this.secured)
      &&front>=this.distance-30&&front<=this.distance-8;
  }
  action(key:string,front:number,speed:number,braked:boolean){
    if(key==='q'&&this.canRecover(front,speed,braked)){
      this.confirmed=this.site.required;
      this.walked=0;
      this.lever='holder';
      this.outside=this.secured=false;
      return;
    }
    if(!this.secured){
      if(key!=='k'||!this.canRecover(front,speed,braked))return;
      this.secured=true;
      this.door=front-2;
      return;
    }
    if(!this.outside){
      if(key==='l')this.lever=this.lever==='holder'?'hand':'holder';
      if(key==='f'){this.outside=true;this.walked=0}
      if(key==='k'&&this.aligned&&this.lever==='holder')this.secured=false;
    }else if(key==='f'&&this.atDoor)this.outside=false;
    else if(key==='l'&&this.atPoints){
      if(this.lever==='hand'&&!this.aligned){this.lever='socket';this.confirmed=null}
      else if(this.lever==='socket'&&!this.aligned)this.confirmed=this.site.required;
      else if(this.lever==='socket')this.lever='hand';
    }
  }
  hint(front:number,speed:number,braked:boolean){
    const gap=this.distance-front;
    if(this.secured){
      if(!this.outside){
        if(this.aligned)return this.lever==='holder'?'K releases the parking brake':'L returns the lever to its holder';
        return this.lever==='holder'?'L takes the switch lever from the cab · F exits':'F exits the cab with the lever';
      }
      if(this.lever==='socket')return this.aligned?'Check the amber direction · L removes the lever':'Switch unlocked · L moves the blades';
      if(this.aligned||this.lever==='holder'){
        const reason=this.aligned?'Route set':'Fetch the lever';
        return reason+(this.atDoor?' · F enters the cab':' · Hold S to walk back');
      }
      return this.atPoints?'L inserts the lever':'Hold W to walk to the switch · S walks back';
    }
    if(gap>100||gap<0)return '';
    if(this.aligned)return 'Switch locked · '+this.confirmed;
    if(!this.failed)return 'Switch request · waiting for confirmation';
    if(gap<=30&&speed===0&&braked)return 'Wrong branch · K secures the tram';
    return 'Switch shows '+this.confirmed+' · need '+this.site.required+' · brake before the points ('+Math.round(gap)+' m)';
  }
}
