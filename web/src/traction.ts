// Optional spring return acts only on traction. A brake setting stays put.
export class Traction {
  spring=true;
  notch=-4;
  private held?:number|'key';
  private elapsed=0;
  power(source:number|'key'){
    if(!this.spring){this.notch=Math.min(4,this.notch+1);return}
    if(this.held!==undefined)return;
    this.held=source;
    this.elapsed=0;
    this.notch=1;
  }
  advance(dt:number){
    if(this.held===undefined)return;
    this.elapsed+=dt;
    this.notch=Math.min(4,1+Math.floor(this.elapsed/.32));
  }
  release(source?:number|'key'){
    if(this.held===undefined||source!==undefined&&source!==this.held)return;
    this.held=undefined;
    this.notch=0;
  }
  manualStopControl(action:'brake'|'coast',fromPad:boolean){
    if(action==='coast'){this.set(0);return}
    // Drop analog power immediately and step to the next stronger whole brake notch.
    if(fromPad)this.set(Math.min(0,Math.ceil(this.notch)));
    this.brake();
  }
  brake(){
    this.release();
    this.notch=Math.max(-4,this.notch-1);
  }
  set(notch:number){
    this.release();
    this.notch=notch;
  }
}
