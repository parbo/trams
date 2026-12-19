// Collect wall-clock intervals, including slow frames. Ignore time in menus.
export class FrameWindow {
  private last?:number;
  private start=0;
  private intervals:number[]=[];
  reset(){
    this.last=undefined;
    this.intervals=[];
  }
  sample(now:number){
    if(this.last===undefined)this.start=now;
    else this.intervals.push(now-this.last);
    this.last=now;
    const elapsed=now-this.start;
    if(elapsed<5000)return;
    const frames=this.intervals.sort((a,b)=>a-b);
    this.intervals=[];
    this.start=now;
    return {
      fps:1000*frames.length/elapsed,
      p95:frames[Math.ceil(frames.length*.95)-1],
      worst:frames.at(-1)!,
    };
  }
}
