import {grove} from '../src/grove.ts';
import * as T from 'three';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
for(const name of ['outbound-full','inbound-full','outbound','inbound']){
  const read=f=>JSON.parse(readFileSync(new URL('../public/routes/'+name+'/'+f+'.json',import.meta.url)));
  const map=new T.Texture();
  const root=grove(read('route'),read('traffic'),()=>22,map);
  assert.equal(root.children.filter(o=>o.material.map===map&&o.material.alphaTest>0).length,root.children.length/2);
  const full=name.endsWith('-full');
  assert.equal(root.children.filter(o=>!o.name).length,full?6:0);
  const count=root.children.filter(o=>o.name==='park').reduce((n,o)=>n+o.count,0)/2;
  assert(count>(full?12000:400));
  console.log(name,count,'park trees');
  for(const mesh of root.children){
    assert(mesh.count>(mesh.name?0:150));
    assert(mesh.instanceMatrix.array.every(Number.isFinite));
  }
}
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {parkFoliage} from '../src/foliage.ts';
const bytes=readFileSync(new URL('../public/models/brunnsparken.glb',import.meta.url));
const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
const planting=scene.getObjectByName('Planting_and_lanterns');
parkFoliage(planting,new T.Texture());
const batches=planting.children.filter(m=>m.isInstancedMesh);
assert.equal(batches.reduce((n,m)=>n+m.count,0),214);
assert.equal(batches.length,4);
