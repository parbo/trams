import * as T from 'three';

export const speeds=['Off','Intermittent','Normal','Fast'];
const bins=192;
export class Wipers {
  mode=0;
  phase=0;
  delay=0;
  water=new Uint8Array(bins);
  private film=new Float32Array(bins);
  get angle(){return .5-.5*Math.cos(this.phase*Math.PI)}
  advance(dt:number,rain:number){
    // Finish a stroke even when switched off. Substeps cover the turnaround.
    while(dt>0){
      const parked=!this.mode&&!this.phase;
      const waiting=this.mode===1&&this.delay>0;
      const rate=this.mode===3?2.45:1.42;
      const remaining=(2-this.phase)/rate;
      const step=parked?dt:waiting?Math.min(dt,this.delay):Math.min(dt,1/120,remaining);
      const deposit=step*rain*rain*.24;
      for(let i=0;i<bins;i++)this.film[i]=Math.min(1,this.film[i]+deposit);
      dt-=step;
      if(parked)break;
      if(waiting){this.delay-=step;continue}
      const start=this.angle;
      this.phase=step===remaining?2:this.phase+step*rate;
      const end=this.phase>=2?0:this.angle;
      if(this.phase>=2){this.phase=0;this.delay=this.mode===1?2.6:0}
      this.film.fill(0,Math.max(0,Math.floor(Math.min(start,end)*bins)-1),Math.ceil(Math.max(start,end)*bins)+1);
    }
    for(let i=0;i<bins;i++)this.water[i]=Math.round(this.film[i]*255);
  }
  clear(){this.phase=this.delay=0;this.film.fill(0);this.water.fill(0)}
}

export class Windscreen extends Wipers {
  private strip=new T.DataTexture(this.water,bins,1,T.RedFormat);
  private u={water:{value:this.strip},sweep:{value:0},elapsed:{value:0},rain:{value:0}};
  readonly pane=new T.Mesh(new T.PlaneGeometry(2.1,1.04),new T.ShaderMaterial({
    uniforms:this.u,transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 glass;
      void main(){
        glass=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 glass;
      uniform sampler2D water;
      uniform float sweep,elapsed,rain;
      float bead(vec2 pos,float size){
        vec2 cell=floor(pos);
        vec2 rnd=fract(sin(vec2(dot(cell,vec2(57.31,17.1)),dot(cell,vec2(32.7,79.8))))*4375.);
        vec2 delta=fract(pos)-.15-rnd*.7;
        return 1.-smoothstep(.0,.015+size*(.07+.22*rnd.y),length(delta));
      }
      void main(){
        vec2 p=vec2(fract(glass.x*2.)-.5,glass.y+.04);
        float a=atan(p.x,p.y);
        float r=length(p);
        float bladeAngle=mix(-1.41,1.30,sweep);
        float blade=(1.-smoothstep(.006,.011,abs(a-bladeAngle)*r))*step(r,.93);
        float coverage=texture2D(water,vec2((a+1.41)/2.71,.5)).r;
        coverage=mix(coverage,max(coverage,rain*.8),smoothstep(.92,.97,r));
        float wet=clamp(coverage+.025*rain,0.,1.);
        vec2 uv=glass*vec2(2.,1.);
        float drop=bead(uv*58.,wet)+bead(uv*27.+vec2(0.,elapsed*1.6),wet);
        float stream=bead(uv*vec2(65.,7.)+vec2(0.,elapsed*2.7),wet);
        float opacity=clamp(.42*wet+drop*.68+stream*.32*wet,0.,.9);
        gl_FragColor=vec4(mix(vec3(.33,.42,.49)+drop*.38,vec3(.008,.011,.014),blade),max(opacity,blade));
        #include <colorspace_fragment>
      }`
  }));
  constructor(){
    super();
    this.pane.position.set(0,-.025,-1.015);
    this.pane.visible=false;
    this.strip.minFilter=this.strip.magFilter=T.LinearFilter;
  }
  override clear(){
    super.clear();
    this.u.elapsed.value=this.u.sweep.value=0;
    this.strip.needsUpdate=true;
  }
  update(dt:number,rain:number){
    if(!rain){if(this.pane.visible)this.clear();this.pane.visible=false;return}
    this.pane.visible=true;
    this.advance(dt,rain);
    this.strip.needsUpdate=true;
    this.u.rain.value=rain;
    this.u.sweep.value=this.angle;
    this.u.elapsed.value+=dt;
  }
}
