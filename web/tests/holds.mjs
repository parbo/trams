import assert from 'node:assert/strict';
import {Holds} from '../src/holds.ts';

const hold=new Holds();
assert(hold.change(1,true));
assert(!hold.change('key',true));
assert(!hold.change(1,false));
assert(!hold.change(1,false)); // lostpointercapture after pointerup
assert(hold.active);
assert(hold.change('key',false));
assert(!hold.active);
hold.change('pad',true);
hold.change(2,true);
hold.clear(); // pause or restart
assert(!hold.active);
assert(hold.change(3,true));
assert(!hold.change(2,false));
assert(hold.active);
