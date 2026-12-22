// Pointer capture loss can follow pointerup. Only the original source may
// release a hold, even when keyboard and touch are used together.
export class Holds {
  private sources=new Set<number|string>();
  change(source:number|string,down:boolean){
    const before=this.active;
    if(down)this.sources.add(source);
    else this.sources.delete(source);
    return before!==this.active;
  }
  get active(){return this.sources.size>0}
  clear(){this.sources.clear()}
}

export class WalkHolds {
  private forward=new Holds();
  private back=new Holds();
  press(source:number|'w'|'s',forward:boolean){
    (forward?this.forward:this.back).change(source,true);
  }
  release(source:number|'w'|'s'){
    this.forward.change(source,false);
    this.back.change(source,false);
  }
  get direction(){return Number(this.forward.active)-Number(this.back.active)}
  clear(){this.forward.clear();this.back.clear()}
}
