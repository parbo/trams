import * as T from 'three';

// Only movers need an extra draw. Static geometry is reprojected from depth.
// RG = UV displacement, B = previous eye depth, A = current eye depth.
export class ObjectMotion {
  readonly target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,
    minFilter:T.NearestFilter,magFilter:T.NearestFilter});
  private scene=new T.Scene();
  private previous=new T.Matrix4();
  private material=new T.ShaderMaterial({
    uniforms:{lastMVP:{value:new T.Matrix4()},pixelSize:{value:new T.Vector2()}},
    vertexShader:`
      uniform mat4 lastMVP;
      varying vec4 oldClip;
      varying float depthNow;
      #ifdef USE_INSTANCING
        attribute mat4 lastInstance;
      #endif
      void main(){
        vec4 p=vec4(position,1.),old=p;
        #ifdef USE_INSTANCING
          old=lastInstance*p;
          p=instanceMatrix*p;
        #endif
        oldClip=lastMVP*old;
        gl_Position=projectionMatrix*modelViewMatrix*p;
        depthNow=gl_Position.w;
      }`,
    fragmentShader:`
      varying vec4 oldClip;
      varying float depthNow;
      uniform vec2 pixelSize;
      void main(){
        vec2 last=.5+.5*oldClip.xy/max(.001,oldClip.w);
        gl_FragColor=vec4(last-gl_FragCoord.xy*pixelSize,oldClip.w,depthNow);
      }`
  });
  private movers=new Map<T.Mesh,{proxy:T.Mesh;last:T.Matrix4;active:boolean}>();
  track(root:T.Object3D){
    root.traverse(node=>{
      if(!(node instanceof T.Mesh)||this.movers.has(node))return;
      const proxy=node instanceof T.InstancedMesh?
        new T.InstancedMesh(node.geometry,this.material,node.instanceMatrix.count):
        new T.Mesh(node.geometry,this.material);
      if(proxy instanceof T.InstancedMesh&&node instanceof T.InstancedMesh){
        proxy.instanceMatrix=node.instanceMatrix;
        proxy.geometry.setAttribute('lastInstance',node.instanceMatrix.clone());
      }
      proxy.frustumCulled=node.frustumCulled;
      proxy.matrixAutoUpdate=false;
      const entry={proxy,last:new T.Matrix4(),active:false};
      proxy.onBeforeRender=()=>{
        this.material.uniforms.lastMVP.value.multiplyMatrices(this.previous,entry.last);
        this.material.uniformsNeedUpdate=true;
      };
      this.movers.set(node,entry);
      this.scene.add(proxy);
    });
  }
  render(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,previous:T.Matrix4){
    this.previous.copy(previous);
    this.material.uniforms.pixelSize.value.set(1/this.target.width,1/this.target.height);
    for(const [mesh,entry] of this.movers){
      const proxy=entry.proxy;
      let visible=true;
      for(let p:T.Object3D|null=mesh;p;p=p.parent)if(!p.visible){visible=false;break}
      proxy.visible=visible&&entry.active;
      entry.active=visible;
      if(!visible)continue;
      proxy.matrix.copy(mesh.matrixWorld);
      proxy.matrixWorldNeedsUpdate=true;
      if(proxy instanceof T.InstancedMesh&&mesh instanceof T.InstancedMesh)proxy.count=mesh.count;
    }
    renderer.setRenderTarget(this.target);
    const alpha=renderer.getClearAlpha();
    renderer.setClearAlpha(0);
    try{renderer.render(this.scene,camera)}
    finally{renderer.setClearAlpha(alpha)}
    for(const [mesh,entry] of this.movers)if(entry.active){
      entry.last.copy(mesh.matrixWorld);
      if(mesh instanceof T.InstancedMesh){
        const prev=entry.proxy.geometry.getAttribute('lastInstance');
        prev.array.set(mesh.instanceMatrix.array);
        prev.needsUpdate=true;
      }
    }
  }
}
