import {movement,position,type Run,type Timetable} from './traffic.ts';

type Pose=NonNullable<ReturnType<typeof movement>>;
type Actor={run:Run;time:number;pose:Pose};
const spacing=40;

// Each tram retains its place in the queue while waiting. Delays affect its
// subsequent stops too, so clearing a platform never teleports the next tram.
export class SharedTrack {
  private data:Pick<Timetable,'shared'|'branch'>;
  private previous?:number;
  private chapterStart?:number;
  private pending:Run[];
  actors:Actor[]=[];
  leader?:Actor;
  constructor(data:Pick<Timetable,'shared'|'branch'>){
    this.data=data;
    this.pending=[...data.shared].sort((a,b)=>a.stops[0][0]-b.stops[0][0]);
  }
  private playerLimit=Infinity;
  get limit(){return this.playerLimit}
  private behind(front:number,branch:boolean){
    // At a merge the two approaches are independent until the holding point.
    const b=this.data.branch;
    if(!branch)return front-spacing;
    return b.exit?Math.min(front-spacing,b.junction-8):Math.max(front-spacing,b.junction-85);
  }
  private conflicts(run:Run,front:number,other?:Run){
    if(!!run.branch===!!other?.branch)return true;
    const b=this.data.branch;
    // Reserve room for the entire articulated tram to clear the junction.
    return b.exit?front<=b.junction+50:front>=b.junction-135;
  }
  sample(run:Run,d:number){
    const b=this.data.branch;
    if(run.branch&&(b.exit?d>b.junction:d<b.junction))return position(b.path,d);
  }
  update(clock:number,player:number,entryBlocked?:(front:number)=>boolean){
    if(this.previous===clock)return;
    this.chapterStart??=clock;
    const dt=clock-(this.previous??clock);
    this.previous=clock;
    const next:Actor[]=[];
    this.leader=undefined;
    for(const actor of this.actors){
      const {run,time,pose}=actor;
      const proposed=movement(run,time+dt);
      if(!proposed)continue;
      let limit=Infinity;
      if(pose.distance<=player&&(this.conflicts(run,player)||!this.data.branch.exit))
        limit=this.behind(player,!!run.branch);
      for(const ahead of next){
        if(this.conflicts(run,ahead.pose.distance,ahead.run)||!this.data.branch.exit)
          limit=Math.min(limit,this.behind(ahead.pose.distance,!!run.branch!==!!ahead.run.branch));
      }
      if(proposed.distance<=limit){
        actor.time+=dt;
        actor.pose=proposed;
      }else if(pose.distance<limit){
        // Find the last safe instant on the actual acceleration curve.
        let low=time,high=time+dt;
        for(let i=0;i<14;i++){
          const mid=(low+high)/2;
          if(movement(run,mid)!.distance<=limit)low=mid;
          else high=mid;
        }
        actor.time=low;
        actor.pose=movement(run,low)!;
      }
      next.push(actor);
    }
    this.pending=this.pending.filter(run=>{
      if(run.stops[0][0]>clock)return true;
      // A blocked service already in progress waits at its chapter-start pose.
      const time=Math.max(this.chapterStart!,run.stops[0][0]);
      const pose=movement(run,time);
      if(!pose)return false;
      const d=pose.distance;
      if(d>player&&entryBlocked?.(d))return true;
      if(Math.abs(player-d)<spacing&&this.conflicts(run,Math.max(d,player)))return true;
      if(next.some(a=>Math.abs(a.pose.distance-d)<spacing&&
        this.conflicts(run,Math.max(d,a.pose.distance),a.run)))return true;
      next.push({run,time,pose});
      return false;
    });
    this.actors=next.sort((a,b)=>b.pose.distance-a.pose.distance);
    this.playerLimit=Infinity;
    for(const actor of this.actors){
      const front=actor.pose.distance;
      if(front>player&&this.conflicts(actor.run,front)){
        const limit=this.behind(front,!!actor.run.branch);
        if(limit<this.playerLimit){
          this.leader=actor;
          this.playerLimit=limit;
        }
      }
    }
  }
}
