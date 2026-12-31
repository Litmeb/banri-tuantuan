import test from 'node:test';
import assert from 'node:assert/strict';
import {PetTurn} from '../preview/domain/PetTurn.js';
test('tap jitter preserves petting; a horizontal turn suppresses it',()=>{
 const p=new PetTurn();p.begin(1,0,0,360);p.move(1,4,3);assert.equal(p.end(1),true);
 p.begin(2,0,0,360);assert.equal(p.move(2,90,2),true);assert.equal(p.end(2),false);assert.equal(p.step(.016,false),Math.PI/2);
});
test('vertical scroll never turns, and a second pointer cannot hijack the gesture',()=>{
 const p=new PetTurn();p.begin(1,0,0,360);assert.equal(p.begin(2,0,0,360),false);
 p.move(2,120,0);assert.equal(p.target,0);assert.equal(p.end(2),false);
 p.move(1,2,30);p.move(1,200,32);assert.equal(p.target,0);assert.equal(p.end(1),false);
});
test('cancel ends drag without petting or continued rotation',()=>{
 const p=new PetTurn();p.begin(1,0,0,360);p.move(1,150,0);p.step(.05,true);p.cancel();
 const a=p.angle;p.move(1,300,0);p.step(.05,true);assert.equal(p.angle,a);assert.equal(p.end(1),false);
});
test('release settles without drift, independent of 30 vs 60 fps',()=>{
 const a=new PetTurn(),b=new PetTurn();for(const p of [a,b]){p.begin(1,0,0,360);p.move(1,120,0);p.end(1);}
 for(let i=0;i<30;i++)a.step(1/30,true);for(let i=0;i<60;i++)b.step(1/60,true);
 assert.ok(Math.abs(a.angle-b.angle)<.0001);const end=a.angle;for(let i=0;i<100;i++)a.step(.03,true);assert.equal(a.angle,end);
});
