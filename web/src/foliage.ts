import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// One cutout shared by all trees, including their depth and shadow passes.
let foliage:T.Texture|undefined;
export function leafMap(){
  if(foliage)return foliage;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const c=canvas.getContext('2d')!;
  let seed=27;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // Paint overlapping sprays from the shaded interior toward the sunlit tips.
  for(let i=0;i<145;i++){
    const angle=i*2.39996,r=201*Math.sqrt(random());
    const x=252+Math.cos(angle)*r,y=256+Math.sin(angle)*r;
    const value=105+random()*74+(280-y)*.19;
    c.strokeStyle='#514232';
    c.lineWidth=1.6;
    c.beginPath();c.moveTo(256+(x-256)*.65,310+(y-310)*.6);c.lineTo(x,y);c.stroke();
    for(let j=0;j<90;j++){
      const a=random()*Math.PI*2,d=Math.sqrt(random());
      const u=x+Math.cos(a)*d*42,v=y+Math.sin(a)*d*35;
      const l=Math.round(Math.min(255,value+random()*62+(y-v)*.85));
      c.fillStyle='rgb('+l+','+l+','+Math.round(.88*l)+')';
      c.beginPath();c.ellipse(u,v,3+random()*5,1.6+random()*2.2,a+random()-.5,0,Math.PI*2);c.fill();
    }
  }
  foliage=new T.CanvasTexture(canvas);
  foliage.colorSpace=T.SRGBColorSpace;
  return foliage;
}

// Crossed sprays with rounded normals. Tilt the outer sprays away from the
// centre and close the top so the canopy also reads from above the tram.
export function crownGeometry(){
  const parts:T.BufferGeometry[]=[];
  for(let i=0;i<7;i++){
    const top=i===6,core=i<3;
    const size=core?2.16:top?1.85:1.43;
    const g=new T.PlaneGeometry(size,size,core?2:1,core?2:1);
    g.rotateX(top?-1.22:core?.16*(i-1):-.45);
    g.translate(0,core?0:top?.25:-.08,core||top?0:.46);
    g.rotateY(i*2.39996);
    const p=g.attributes.position,n=g.attributes.normal;
    for(let k=0;k<p.count;k++){
      const v=new T.Vector3().fromBufferAttribute(p,k);
      v.y+=.23;
      v.normalize();
      n.setXYZ(k,v.x,v.y,v.z);
    }
    parts.push(g);
  }
  return mergeGeometries(parts);
}

export function crowns(count:number,map:T.Texture){
  const material=new T.MeshStandardMaterial({map,alphaTest:.36,side:T.DoubleSide,roughness:.92});
  material.shadowSide=T.DoubleSide;
  // Both sides of a spray share the canopy normal. Keep shaded foliage
  // translucent to sunlight without enabling sorted transparency.
  material.onBeforeCompile=s=>{
    // Hide edge-on cards before they read as dark stripes through a crown.
    s.fragmentShader=s.fragmentShader.replace('#include <alphatest_fragment>',`
      vec3 planeNormal=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
      float facing=abs(dot(planeNormal,normalize(vViewPosition)));
      diffuseColor.a*=smoothstep(.08,.46,facing);
      #include <alphatest_fragment>
    `).replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal *= faceDirection;')
      .replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * .18;');
  };
  return new T.InstancedMesh(crownGeometry(),material,count);
}

export function wood(tall:boolean){
  const h=tall?8:5;
  const stem=new T.CylinderGeometry(.095,tall?.34:.21,h,6,1,true);
  const parts=[stem];
  for(let i=0;i<4;i++){
    const fork=new T.CylinderGeometry(.035,tall?.14:.09,h*.46,3,1,true);
    fork.translate(0,h*.23,0);
    fork.rotateZ(.44+i*.058);
    fork.rotateY(i*2.39996);
    fork.translate(0,h*(i*.065-.09),0);
    parts.push(fork);
  }
  return mergeGeometries(parts);
}

// model_park.py exports each crown as four stacked solid rings. The trees
// have eight sides and the planter shrubs five. Preserve the authored stems.
export function parkFoliage(group:T.Object3D,map=leafMap()){
  const colours:Record<string,number>={leaf:0x83a44c,lime:0xa3bc63,pine:0x628048,sage:0x99ac79};
  for(const mesh of [...group.children]){
    if(!(mesh instanceof T.Mesh)||!colours[mesh.material.name])continue;
    const g=mesh.geometry,index=g.index;
    if(!index)continue;
    const boxes:T.Box3[]=[];
    const p=new T.Vector3(),size=new T.Vector3();
    for(let i=0;i<index.count;){
      const box=new T.Box3();
      // The first complete ring distinguishes the shrubs from tree crowns.
      const expand=(n:number)=>{
        for(let j=0;j<n&&i<index.count;j++,i++)
          box.expandByPoint(p.fromBufferAttribute(g.attributes.position,index.getX(i)));
      };
      expand(48);
      box.getSize(size);
      const n=Math.max(size.x,size.z)>1.8?336:192;
      expand(n-48);
      box.getSize(size);
      if(size.x>5||size.z>5||size.y>7||size.y<.5){boxes.length=0;break}
      boxes.push(box);
    }
    if(!boxes.length)continue;
    const batch=crowns(boxes.length,map);
    const obj=new T.Object3D();
    boxes.forEach((box,i)=>{
      box.getCenter(obj.position);
      box.getSize(obj.scale).multiplyScalar(.54);
      obj.rotation.y=i*2.39996;
      obj.updateMatrix();
      batch.setMatrixAt(i,obj.matrix);
      batch.setColorAt(i,new T.Color(colours[mesh.material.name]));
    });
    group.add(batch);
    group.remove(mesh);
    g.dispose();
  }
}
