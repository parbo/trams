import type {Pack} from './scene';

export class Crossing {
  distance:number;
  offset=4.2;
  warned=false;
  private started?:number;
  private last?:number;
  constructor(pack:Pack){
    const stop=pack.stops.find(s=>s.name==='Brunnsparken')!;
    const point=pack.path.find(p=>p.distance_m>stop.distance_m+8 &&
      p.distance_m<stop.distance_m+50 && p.tags?.railway==='crossing');
    this.distance=point?.distance_m??Infinity;
  }
  get clear(){return this.warned&&this.offset>=2.6}
  get limit(){return this.started!==undefined&&!this.clear?this.distance-4:undefined}
  get walking(){return this.warned?this.offset<3.6:this.started!==undefined&&this.offset>.55}
  update(clock:number,front:number,speed:number,bell:boolean){
    const gap=this.distance-front;
    if(gap<0||(this.started===undefined&&gap>Math.max(34,speed*2+speed*speed/2)))return;
    this.started??=clock;
    const elapsed=clock-(this.last??clock);
    this.last=clock;
    if(this.warned)this.offset=Math.max(this.offset,Math.min(3.6,this.offset+elapsed*1.65));
    else this.offset=Math.max(.55,this.offset-elapsed*1.2);
    if(bell)this.warned=true;
  }
}
