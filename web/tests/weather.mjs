import assert from 'node:assert/strict';
import * as T from 'three';
import {times,forecasts,air,conditions,lightCity,Precipitation} from '../src/weather.ts';

const city=new T.Scene(),cab=new T.Scene();
const {set,light}=lightCity(city,false,cab);
const particles=new Precipitation();
for(const t of times)for(const w of forecasts){
  set(t,w);
  particles.update(100,false);
  const count=particles.mesh.count;
  assert.ok(count>=0&&count<=particles.mesh.instanceMatrix.count);
  assert.equal(particles.mesh.visible,w.includes('rain')||w==='Snow');
  assert.equal(air.snowCover.value,Number(w==='Snow'));
  assert.equal(air.wetness.value>0,w.includes('rain'));
  assert.equal(cab.fog,null);
  assert.ok(city.fog.color.equals(air.horizon.value));
  assert.ok(light.intensity>0&&city.fog.density>0);
  particles.update(100,true);
  assert.ok(count===0||particles.mesh.count<count);
}
assert.ok(conditions('Night','Sunny').ambient<conditions('Day','Sunny').ambient);
const dusk=conditions('Evening','Overcast').tint;
assert.ok(dusk.r<dusk.g&&dusk.g<dusk.b);
assert.ok(conditions('Day','Heavy rain').rain>conditions('Day','Light rain').rain);
set('Day','Overcast');
particles.update(101,false);
assert.equal(particles.mesh.count,0);
assert.equal(air.darkness.value,0);
assert.equal(air.wetness.value,0);
assert.equal(air.snowCover.value,0);
