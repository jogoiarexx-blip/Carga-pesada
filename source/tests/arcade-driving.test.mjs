import test from 'node:test';import assert from 'node:assert/strict';
import {HANDLING,handlingFor,pedal,torqueFactor,updateSlipstream,slipstreamState,chaseFov,bodyRoll,suspensionPitch} from '../src/arcade-driving.mjs';
import {CONTRACTS,VEHICLES,driveStep} from '../src/core.mjs';
import {createSession,advanceSession} from '../src/session.mjs';
import {expandedContract} from '../src/santa-brava.mjs';
import {cameraPose} from '../src/motion.mjs';
test('six distinct truck profiles and torque taper without changing top speeds',()=>{
 assert.equal(Object.keys(HANDLING).length,6);assert.equal(new Set(VEHICLES.map(v=>handlingFor(v).response)).size,6);
 for(const v of VEHICLES){assert.ok(torqueFactor(v,0,30)>1);assert.equal(torqueFactor(v,30,30),1);assert.ok(handlingFor(v).steer>0);}
});
test('analog pedals accept full keyboard input, proportional triggers and invalid values',()=>{
 assert.equal(pedal(true),1);assert.equal(pedal(false),0);assert.equal(pedal(.5),.5);assert.equal(pedal(NaN),0);assert.equal(pedal(2),1);
 const initial=()=>({s:0,x:-3.4,speed:0,lateral:0,elapsed:0,cargo:100,health:100,fuel:100});
 const a=initial(),b=initial(),c=CONTRACTS[0],v=VEHICLES[0],p={engine:0,brakes:0};
 driveStep(a,{gas:true},v,p,c,1/60);driveStep(b,{gas:.5},v,p,c,1/60);assert.ok(Math.abs(a.speed-2*b.speed)<1e-9);
});
test('draft requires speed, charges in two seconds, collision clears charge and cooldown prevents stacking',()=>{
 const run={s:0,x:3.4,speed:0,slip:0,boost:0,boostCooldown:0},rival={s:30,x:3.4,speed:0};
 assert.equal(slipstreamState(run,rival).state,'ready');assert.equal(updateSlipstream(run,rival,2),false);
 run.speed=rival.speed=20;assert.equal(updateSlipstream(run,rival,1),false);assert.equal(slipstreamState(run,rival).fraction,.5);
 assert.equal(updateSlipstream(run,rival,1,true),false);assert.equal(run.slip,0);
 for(let i=0;i<119;i++)assert.equal(updateSlipstream(run,rival,1/60),false);
 assert.equal(updateSlipstream(run,rival,1/60),true);assert.equal(run.boost,3);assert.equal(run.boostCooldown,12);
 run.boost=0;assert.equal(updateSlipstream(run,rival,1),false);assert.equal(slipstreamState(run,rival).state,'cooldown');
});
test('camera effect bounded and disabled for reduced motion, interior and high camera',()=>{
 assert.equal(chaseFov(100,3,0,true),48);assert.equal(chaseFov(100,3,1),48);assert.equal(chaseFov(100,3,2),48);
 assert.equal(chaseFov(0,0,0),48);assert.ok(chaseFov(35,3,0)>chaseFov(35,0,0));assert.ok(chaseFov(100,3,0)<=59);
 assert.ok(Math.abs(bodyRoll(VEHICLES[0],999,999))<=.075);assert.ok(Math.abs(suspensionPitch(-100))<=.035);
 const flat=cameraPose({x:0,y:10,z:0},{x:0,y:0,z:-1},VEHICLES[0]),up=cameraPose({x:0,y:10,z:0},{x:0,y:.1,z:-1},VEHICLES[0]);assert.ok(up.position.y<flat.position.y&&up.look.y>flat.look.y);
});
test('expanded duel is deterministic with partial throttle across frame rates',()=>{
 const c=expandedContract(CONTRACTS.find(x=>x.race)),parts={health:100,engine:1,brakes:1};
 const run=hz=>{const s=createSession(c,VEHICLES[0],parts);for(let i=0;i<hz*10;i++)advanceSession(s,{gas:.65,steer:.12},1/hz);return s.run};
 assert.ok(Math.abs(run(30).s-run(120).s)<.001);
});
