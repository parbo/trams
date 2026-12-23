import * as T from 'three';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
import {RenderBudget,type Mode} from './quality.ts';
import {ObjectMotion} from './motion.ts';
import {air} from './weather.ts';
import {screenVertex,resolveFragment,highlightsFragment,displayFragment} from './resolve.ts';

function target(){
  return new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:T.HalfFloatType});
}
const jitter=[[0,-.1667],[-.25,.1667],[.25,-.3889],[-.375,-.0556],
  [.125,.2778],[-.125,-.2778],[.375,.0556],[-.4375,.3889]];

export class Cinema {
  readonly budget:RenderBudget;
  readonly motion=new ObjectMotion();
  blur=true;
  private source=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1)});
  private history=target();
  private resolved=target();
  private glow=target();
  private frame=0;
  private lastVP=new T.Matrix4();
  private lastOffset=new T.Vector2();
  private position=new T.Vector3();
  private rotation=new T.Quaternion();
  private valid=false;
  private u={
    texel:{value:new T.Vector2()},cityColor:{value:this.source.texture},
    sceneDepth:{value:this.source.depthTexture},historyBuffer:{value:this.history.texture},
    objectMotion:{value:this.motion.target.texture},hasMotion:{value:false},
    useHistory:{value:false},inverseProjection:{value:new T.Matrix4()},toPrevious:{value:new T.Matrix4()},
    jitterDelta:{value:new T.Vector2()},projectionScale:{value:1},phase:{value:0},
    shutter:{value:0},highlights:{value:this.glow.texture},
  };
  private pass(fragmentShader:string){
    return new FullScreenQuad(new T.ShaderMaterial({uniforms:this.u,vertexShader:screenVertex,
      fragmentShader,depthTest:false,depthWrite:false}));
  }
  private resolve=this.pass(resolveFragment);
  private highlights=this.pass(highlightsFragment);
  private display=this.pass(displayFragment);
  private renderer:T.WebGLRenderer;
  private light:T.DirectionalLight;
  // Second shadow projection only. The first light supplies all sunlight.
  private distant=new T.DirectionalLight(0xffffff,0);
  private refresh=0;
  constructor(renderer:T.WebGLRenderer,light:T.DirectionalLight){
    this.renderer=renderer;
    this.light=light;
    this.budget=new RenderBudget(renderer.extensions.has('EXT_color_buffer_float'),
      matchMedia('(pointer:coarse)').matches||navigator.hardwareConcurrency<=4);
    renderer.shadowMap.type=T.PCFShadowMap;
    renderer.shadowMap.autoUpdate=false;
    light.shadow.mapSize.set(1536,1536);
    Object.assign(light.shadow.camera,{left:-50,right:50,top:50,bottom:-50,near:1,far:240});
    light.shadow.camera.updateProjectionMatrix();
    light.shadow.normalBias=.045;
    light.shadow.bias=-.00015;
    light.shadow.radius=2;
    light.parent?.add(this.distant);
    const far=this.distant.shadow;
    far.autoUpdate=false;
    far.mapSize.set(2048,2048);
    Object.assign(far.camera,{left:-280,right:280,top:280,bottom:-280,near:1,far:1000});
    far.camera.updateProjectionMatrix();
    far.normalBias=.19;
    far.bias=-.00014;
    far.radius=1.5;
    this.blur=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  choose(mode:Mode){this.budget.choose(mode);this.resize()}
  get worldSize(){return this.budget.settings.temporal?this.source:this.renderer.domElement}
  resize(){
    const r=this.renderer,q=this.budget.settings;
    const ratio=this.budget.ratio(innerWidth,innerHeight,devicePixelRatio);
    // Keep the dashboard at display resolution as the outdoor pass scales.
    const displayLimit=Math.sqrt((q.temporal?4150000:2100000)/Math.max(1,innerWidth*innerHeight));
    r.setPixelRatio(Math.max(ratio,Math.min(devicePixelRatio,q.temporal?2:1,displayLimit)));
    r.setSize(innerWidth,innerHeight);
    const w=Math.max(1,Math.floor(innerWidth*ratio)),h=Math.max(1,Math.floor(innerHeight*ratio));
    r.shadowMap.enabled=this.light.castShadow=q.shadows;
    this.distant.visible=this.distant.castShadow=q.shadows;
    this.refresh=0;
    r.shadowMap.needsUpdate=q.shadows;
    for(const t of [this.source,this.history,this.resolved])t.setSize(q.temporal?w:1,q.temporal?h:1);
    this.glow.setSize(Math.max(1,w>>2),Math.max(1,h>>2));
    this.motion.target.setSize(q.shadows?Math.max(1,w>>1):1,q.shadows?Math.max(1,h>>1):1);
    this.u.texel.value.set(1/w,1/h);
    this.valid=false;
  }
  reset(){this.valid=false}
  render(scene:T.Scene,camera:T.PerspectiveCamera,dt:number){
    const r=this.renderer,u=this.u;
    if(this.budget.sample(dt))this.resize();
    const q=this.budget.settings;
    if(!q.temporal){r.render(scene,camera);return}
    camera.updateMatrixWorld();
    if(q.shadows){
      const focus=this.light.target.position;
      camera.getWorldDirection(focus).multiplyScalar(15).add(camera.position).round();
      this.light.position.copy(air.lightDir.value).multiplyScalar(130).add(focus);
      this.light.target.updateMatrixWorld();
      // Reuse the distant map for up to 100 ms. Recenter immediately on
      // jumps, keeping the coverage stable when looking around in the cab.
      this.refresh-=dt;
      const centre=this.distant.target.position;
      if(this.refresh<=0||centre.distanceToSquared(camera.position)>64){
        centre.copy(camera.position).round();
        this.distant.position.copy(air.lightDir.value).multiplyScalar(500).add(centre);
        this.distant.target.updateMatrixWorld();
        this.distant.shadow.needsUpdate=true;
        this.refresh=.1;
      }
      r.shadowMap.needsUpdate=true;
    }
    const projection=camera.projectionMatrix,e=projection.elements;
    const x=e[8],y=e[9],offset=jitter[this.frame++%jitter.length];
    const dx=offset[0]*u.texel.value.x,dy=offset[1]*u.texel.value.y;
    u.useHistory.value=this.valid&&dt<.12&&this.position.distanceTo(camera.position)<4&&
      this.rotation.angleTo(camera.quaternion)<.25;
    u.shutter.value=this.blur&&dt>0?Math.min(.46,.006/dt):0;
    u.phase.value=this.frame%8/8;
    u.jitterDelta.value.set(dx,dy).sub(this.lastOffset);
    this.lastOffset.set(dx,dy);
    this.position.copy(camera.position);
    this.rotation.copy(camera.quaternion);
    e[8]-=2*dx;e[9]-=2*dy;
    camera.projectionMatrixInverse.copy(projection).invert();
    u.inverseProjection.value.copy(camera.projectionMatrixInverse);
    u.projectionScale.value=e[5]*.5/ u.texel.value.y;
    u.toPrevious.value.multiplyMatrices(this.lastVP,camera.matrixWorld);
    try{
      r.setRenderTarget(this.source);
      r.render(scene,camera);
      u.hasMotion.value=q.shadows;
      if(q.shadows)this.motion.render(r,camera,this.lastVP);
      this.lastVP.multiplyMatrices(projection,camera.matrixWorldInverse);
      u.cityColor.value=this.source.texture;
      u.historyBuffer.value=this.history.texture;
      r.setRenderTarget(this.resolved);
      this.resolve.render(r);
      u.cityColor.value=this.resolved.texture;
      r.setRenderTarget(this.glow);
      this.highlights.render(r);
      r.setRenderTarget(null);
      this.display.render(r);
      [this.history,this.resolved]=[this.resolved,this.history];
      this.valid=true;
    }finally{
      r.setRenderTarget(null);
      e[8]=x;e[9]=y;
      camera.projectionMatrixInverse.copy(projection).invert();
    }
  }
}
