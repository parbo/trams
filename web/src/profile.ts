// Keep constant-size totals across five-second windows and partial windows.
export class DriveProfile {
  private last?:number;
  private elapsed=0;
  private frames=0;
  private worst=0;
  private distance=0;
  pause(){this.last=undefined}
  sample(now:number,distance:number){
    if(this.last!==undefined){
      const interval=now-this.last;
      this.elapsed+=interval;
      this.frames++;
      if(interval>this.worst){
        this.worst=interval;
        this.distance=distance;
      }
    }
    this.last=now;
  }
  summary(){
    if(!this.elapsed)return '';
    return 'Measured '+(this.elapsed/1000).toFixed(1)+' s · '+(1000*this.frames/this.elapsed).toFixed(1)+
      ' FPS average · worst '+this.worst.toFixed(1)+' ms at '+Math.round(this.distance)+' m';
  }
}

// Collect wall-clock intervals, including slow frames. Ignore time in menus.
export class FrameWindow {
  private last?:number;
  private start=0;
  private intervals:number[]=[];
  private draws=0;
  private triangles=0;
  private peakDraws=0;
  private peakTriangles=0;
  private pending=0;
  private peakPending=0;
  private streamingWorst=0;
  reset(){
    this.last=undefined;
    this.intervals=[];
    this.draws=this.triangles=this.peakDraws=this.peakTriangles=0;
    this.pending=this.peakPending=this.streamingWorst=0;
  }
  sample(now:number,work:{calls:number;triangles:number},pending=0){
    if(this.last===undefined)this.start=now;
    else{
      this.intervals.push(now-this.last);
      // Include the interval when the last outstanding tile finishes.
      if(this.pending||pending)this.streamingWorst=Math.max(this.streamingWorst,now-this.last);
      this.draws+=work.calls;
      this.triangles+=work.triangles;
      this.peakDraws=Math.max(this.peakDraws,work.calls);
      this.peakTriangles=Math.max(this.peakTriangles,work.triangles);
    }
    this.peakPending=Math.max(this.peakPending,pending);
    this.pending=pending;
    this.last=now;
    const elapsed=now-this.start;
    if(elapsed<5000)return;
    const frames=this.intervals.sort((a,b)=>a-b);
    const result={
      peakPending:this.peakPending,streamingWorst:this.streamingWorst,
      meanDraws:Math.round(this.draws/frames.length),
      meanTriangles:Math.round(this.triangles/frames.length),
      peakDraws:this.peakDraws,peakTriangles:this.peakTriangles,
      fps:1000*frames.length/elapsed,
      p95:frames[Math.ceil(frames.length*.95)-1],
      worst:frames.at(-1)!,
    };
    this.reset();
    this.pending=this.peakPending=pending;
    this.last=now;
    this.start=now;
    return result;
  }
}
