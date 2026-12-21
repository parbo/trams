// Collect wall-clock intervals, including slow frames. Ignore time in menus.
export class FrameWindow {
  private last?:number;
  private start=0;
  private intervals:number[]=[];
  private draws=0;
  private triangles=0;
  private peakDraws=0;
  private peakTriangles=0;
  reset(){
    this.last=undefined;
    this.intervals=[];
    this.draws=this.triangles=this.peakDraws=this.peakTriangles=0;
  }
  sample(now:number,work:{calls:number;triangles:number}){
    if(this.last===undefined)this.start=now;
    else{
      this.intervals.push(now-this.last);
      this.draws+=work.calls;
      this.triangles+=work.triangles;
      this.peakDraws=Math.max(this.peakDraws,work.calls);
      this.peakTriangles=Math.max(this.peakTriangles,work.triangles);
    }
    this.last=now;
    const elapsed=now-this.start;
    if(elapsed<5000)return;
    const frames=this.intervals.sort((a,b)=>a-b);
    const result={
      meanDraws:Math.round(this.draws/frames.length),
      meanTriangles:Math.round(this.triangles/frames.length),
      peakDraws:this.peakDraws,peakTriangles:this.peakTriangles,
      fps:1000*frames.length/elapsed,
      p95:frames[Math.ceil(frames.length*.95)-1],
      worst:frames.at(-1)!,
    };
    this.reset();
    this.last=now;
    this.start=now;
    return result;
  }
}
