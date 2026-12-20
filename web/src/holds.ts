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
