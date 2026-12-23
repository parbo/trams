// All passes operate in linear radiance. History alpha stores positive
// view-space distance, avoiding half-float precision loss near depth=1.
export const screenVertex=`
  varying vec2 coord;
  void main(){coord=uv; gl_Position=vec4(position.xy,0.,1.);}
`;

const common=`
  varying vec2 coord;
  uniform sampler2D cityColor,sceneDepth,objectMotion;
  uniform vec2 texel,jitterDelta;
  uniform mat4 inverseProjection,toPrevious;
  uniform bool useHistory,hasMotion;
  vec3 reconstruct(vec2 uv){
    vec4 p=inverseProjection*vec4(uv*2.-1.,texture2D(sceneDepth,uv).r*2.-1.,1.);
    return p.xyz/p.w;
  }
  vec3 previous(vec3 p){
    vec4 q=toPrevious*vec4(p,1.);
    if(hasMotion){
      vec4 motion=texture2D(objectMotion,coord);
      if(motion.w>0.&&abs(motion.w+p.z)<.02-.015*p.z)return vec3(coord+motion.xy,motion.z);
    }
    return vec3(.5+.5*q.xy/max(.001,q.w),q.w);
  }
`;

export const resolveFragment=common+`
  uniform sampler2D historyBuffer;
  uniform float projectionScale,phase;
  // Short-range obscurance from the angle and distance of nearby surfaces.
  float contact(vec3 p){
    vec3 n=normalize(cross(dFdx(p),dFdy(p)));
    if(p.z < -140.||p.z>-.35)return 1.;
    float radius=clamp(-p.z*.045,.19,1.35);
    float pixels=clamp(projectionScale*radius/(-p.z),3.,48.);
    float angle=6.283185*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837)))+phase);
    vec2 dir=vec2(cos(angle),sin(angle));
    float ao=0.;
    for(int i=0;i<8;i++){
      vec3 v=reconstruct(coord+dir*texel*pixels*(.14+float(i)*.113))-p;
      float d=max(.001,length(v));
      ao+=max(dot(n,v)/d-.12,0.)*(1.-smoothstep(.05*radius,radius*1.6,d));
      dir=mat2(-.737,.676,-.676,-.737)*dir;
    }
    return max(.48,1.-ao*.23);
  }
  void main(){
    vec3 p=reconstruct(coord);
    vec3 rgb=texture2D(cityColor,coord).rgb;
    float shade=contact(p);
    vec3 result=rgb*shade;
    if(useHistory){
      vec3 old=previous(p);
      // The accumulated image is on a stable grid, unlike the raw samples.
      old.xy+=jitterDelta;
      vec4 last=texture2D(historyBuffer,old.xy);
      if(old.z>0.&&abs(last.a-old.z)<max(.055,old.z*.035)
         &&all(lessThan(abs(old.xy-.5),vec2(.5)))){
        vec3 lo=rgb,hi=rgb;
        for(int i=0;i<4;i++){
          vec2 off=i<2?vec2(1.,0.):vec2(0.,1.);
          vec3 tap=texture2D(cityColor,coord+texel*off*(i%2==0?1.:-1.)).rgb;
          lo=min(lo,tap); hi=max(hi,tap);
        }
        // Clip history to the current neighbourhood at newly exposed edges.
        vec3 clipped=clamp(last.rgb,lo*min(shade,.86),hi+.004);
        float speed=length((coord-old.xy)/texel);
        result=mix(result,clipped,mix(.86,.48,smoothstep(.5,12.,speed)));
      }
    }
    gl_FragColor=vec4(result,-p.z);
  }
`;

export const highlightsFragment=`
  varying vec2 coord;
  uniform sampler2D cityColor;
  uniform vec2 texel;
  void main(){
    vec3 sum=vec3(0.);
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      vec3 col=texture2D(cityColor,coord+texel*vec2(float(i),float(j))*1.5).rgb;
      float light=max(max(col.r,col.g),col.b);
      sum+=col*smoothstep(.78,1.65,light);
    }
    gl_FragColor=vec4(sum/9.,1.);
  }
`;

export const displayFragment=common+`
  uniform sampler2D highlights;
  uniform float shutter;
  void main(){
    vec4 centre=texture2D(cityColor,coord);
    vec3 color=centre.rgb;
    vec3 neighbours=texture2D(cityColor,coord+vec2(texel.x,0.)).rgb+
      texture2D(cityColor,coord-vec2(texel.x,0.)).rgb+
      texture2D(cityColor,coord+vec2(0.,texel.y)).rgb+
      texture2D(cityColor,coord-vec2(0.,texel.y)).rgb;
    color+=clamp((color-neighbours*.25)*.35,-color*.16,color*.16);
    if(useHistory&&shutter>0.){
      vec3 p=reconstruct(coord);
      vec2 velocity=coord-previous(p).xy-jitterDelta;
      float pixels=length(velocity/texel);
      if(pixels>1.&&pixels<110.){
        vec2 span=velocity*min(shutter,8./pixels);
        float total=1.;
        for(int i=-2;i<=2;i++){
          if(i==0)continue;
          vec4 tap=texture2D(cityColor,coord+span*float(i)*.25);
          float weight=1.-smoothstep(.025,.12,abs(tap.a-centre.a)/max(.1,centre.a));
          color+=weight*tap.rgb;
          total+=weight;
        }
        color/=total;
      }
    }
    vec3 glow=vec3(0.);
    for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
      float weight=float((2-abs(x))*(2-abs(y)));
      glow+=weight*texture2D(highlights,coord+texel*vec2(float(x),float(y))*5.).rgb;
    }
    gl_FragColor=vec4(color+glow*(.065/16.),1.);
    #include <tonemapping_fragment>
    gl_FragColor.rgb=clamp((gl_FragColor.rgb-.18)*1.12+.18,0.,1.);
    #include <colorspace_fragment>
  }
`;
