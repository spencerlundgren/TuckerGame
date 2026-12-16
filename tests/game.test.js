import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Game,LEVELS} from '../src/game.js';
import {findPath,blocked,distance} from '../src/navigation.js';

const advance=(game,seconds)=>{for(let t=0;t<seconds-1e-8;t+=.025)game.update(.025);};
function setup({boss=false}={}){
  const game=new Game({random:()=>.5});game.start();
  if(boss)game.load(2,{boss:true,checkpoint:{defeated:[],level:2}});
  game.cooldown=0;game.updateMice=()=>{};
  for(const e of game.enemies){e.x=10;e.z=game.config.goal.z+3;}
  return game;
}
function nearTarget(game,d=2){const e=game.enemies[0];e.x=game.player.x;e.z=game.player.z-d;return e;}

test('each regular level has 18 people spread across a ten-times-longer route',()=>{
  const g=setup();for(let i=0;i<3;i++){
    g.load(i);assert.equal(g.enemies.length,18);assert.equal(g.player.energy,3);assert.ok(g.enemies.every(e=>e.kind==='human'));
    assert.equal(g.bounds.z*2,640);assert.equal(g.config.spawn.z-g.config.goal.z,53*10);
    assert.equal(g.config.checkpoint.z,(g.config.spawn.z+g.config.goal.z)/2);
    assert.ok(g.enemies[0].z>g.config.checkpoint.z);assert.ok(g.enemies.at(-1).z<g.config.checkpoint.z-200);
    assert.ok(g.enemies.every(e=>!blocked(e,g.obstacles)));
  }
});
test('point-and-click navigation routes around solid furniture',()=>{
  const obstacles=[{x:0,z:0,w:4,d:5}],path=findPath({x:0,z:8},{x:0,z:-8},{x:12,z:20},obstacles);
  assert.ok(path.length>0);assert.ok(path.every(p=>!blocked(p,obstacles)));assert.deepEqual(path.at(-1),{x:0,z:-8});
  assert.deepEqual(findPath({x:0,z:8},{x:0,z:0},{x:12,z:20},obstacles),[]);
});
test('every complete level route is reachable through its furniture and doorways',()=>{
  const g=setup();
  for(let i=0;i<3;i++){
    g.load(i);
    const route=findPath(g.player,g.config.goal,g.bounds,g.obstacles);
    assert.ok(route.length>0,`level ${i+1} needs a path to its finish`);
    assert.ok(route.every(p=>!blocked(p,g.obstacles)));
  }
});
test('double-clicking a human waits instead of chasing; moving postpones repeated attacks',()=>{
  const g=setup(),e=nearTarget(g,8);g.select(e.id);assert.equal(g.path.length,0);
  g.move({x:3,z:g.config.spawn.z});assert.equal(g.targetId,e.id);
  advance(g,.2);assert.equal(e.venom,0);
  g.path=[];e.x=g.player.x;e.z=g.player.z-2;
  advance(g,1.8);assert.equal(e.hp,0,'repeated bites must not reset venom forever');
});
test('off-screen targets are cleared and mouse orders replace human targets',()=>{
  const g=setup(),e=nearTarget(g);g.select(e.id);g.setVisibility([]);assert.equal(g.targetId,null);
  g.select(e.id);const m=g.mice[0];g.select(m.id);assert.equal(g.targetId,m.id);assert.equal(g.chasingMouse,true);
  g.setVisibility([]);assert.equal(g.targetId,null);assert.equal(g.chasingMouse,false);assert.equal(g.path.length,0);
});
test('three food mice restore a full energy bar without overflow',()=>{
  const g=setup();g.player.energy=0;for(const m of g.mice.slice(0,4))g.eat(m);assert.equal(g.player.energy,3);
});
test('bite and spit remain available at zero energy; pound does not',()=>{
  const g=setup(),e=nearTarget(g);g.player.energy=0;g.select(e.id);g.setAttack('pound');g.update(.025);assert.equal(g.jump,null);
  g.setAttack('spit');g.update(.025);assert.ok(e.blind>0);assert.equal(g.player.energy,0);
  g.setAttack('bite');g.cooldown=0;advance(g,1.5);assert.equal(e.hp,0);
});
test('squeeze costs an initial segment then drains a second segment while held',()=>{
  const g=setup(),e=nearTarget(g);g.select(e.id);g.setSpace(true);g.update(.025);
  assert.ok(g.player.energy<2&&g.player.energy>1.9);assert.ok(g.squeeze);
  advance(g,2.05);assert.equal(e.hp,0);assert.ok(Math.abs(g.player.energy-1)<1e-6);
});
test('releasing Space ends squeeze; insufficient energy cannot finish it',()=>{
  const g=setup(),e=nearTarget(g);g.player.energy=1.25;g.select(e.id);g.setSpace(true);advance(g,.8);
  assert.equal(e.hp,1);assert.equal(g.squeeze,null);assert.equal(g.player.energy,0);
  g.player.energy=3;g.cooldown=0;g.update(.025);assert.ok(g.squeeze);g.setSpace(false);assert.equal(g.squeeze,null);
});
test('pound kills its target, costs two energy, and temporarily knocks down nearby humans',()=>{
  const g=setup(),target=nearTarget(g,6),other=g.enemies[1];other.x=target.x+3;other.z=target.z;
  g.select(target.id);g.setAttack('pound');g.update(.025);assert.ok(g.jump);assert.equal(g.player.energy,1);
  assert.deepEqual(g.jump.start,g.config.spawn,'an in-range pound must launch without slithering to the target');
  advance(g,.5);assert.ok(g.player.y>6);assert.ok(distance(g.player,g.jump.start)>2);assert.ok(distance(g.player,target)>2);
  advance(g,.7);assert.equal(target.hp,0);assert.ok(other.knock>0);assert.equal(other.hp,1);assert.equal(g.player.y,0);
});
test('out-of-range pound slithers only to jumping range, then travels through the air to the target',()=>{
  const g=setup(),target=nearTarget(g,20);g.updateEnemies=()=>{};
  g.setAttack('pound');g.select(target.id);
  for(let t=0;t<5&&!g.jump;t+=.025){assert.equal(g.player.energy,3);g.update(.025);}
  assert.ok(g.jump,'a distant pound target should trigger an approach and a leap');
  const launchDistance=distance(g.jump.start,target);
  assert.ok(launchDistance>11.5&&launchDistance<=12,'launch at the edge of jumping range, not at the target');
  assert.ok(g.jump.start.z<g.config.spawn.z);assert.equal(g.player.energy,1);
  advance(g,.5);assert.ok(g.player.y>6);assert.ok(distance(g.player,g.jump.start)>4);assert.ok(distance(g.player,target)>4);
  advance(g,.7);assert.equal(target.hp,0);assert.equal(distance(g.player,target),0);
});
test('pound approach follows a moving target but never launches beyond jumping range',()=>{
  const g=setup(),target=nearTarget(g,18);g.updateEnemies=dt=>{if(!g.jump)target.z-=dt;};
  g.setAttack('pound');g.select(target.id);
  for(let t=0;t<5&&!g.jump;t+=.025)g.update(.025);
  assert.ok(g.jump);assert.ok(distance(g.jump.start,target)<=12);assert.ok(distance(g.jump.start,target)>11.5);
});
test('manual repositioning postpones a pound approach and off-screen cancellation stops automatic movement',()=>{
  const g=setup(),target=nearTarget(g,18);g.updateEnemies=()=>{};
  g.setAttack('pound');g.select(target.id);advance(g,.1);assert.ok(g.approachingPound);
  g.move({x:8,z:g.config.spawn.z});advance(g,.5);
  assert.equal(g.approachingPound,false);assert.equal(g.jump,null);assert.equal(g.targetId,target.id);assert.ok(g.path.length>0);
  g.select(target.id);advance(g,.1);assert.ok(g.approachingPound);
  g.setVisibility([]);const stopped={x:g.player.x,z:g.player.z};advance(g,.5);
  assert.equal(g.targetId,null);assert.equal(g.path.length,0);assert.equal(distance(g.player,stopped),0);assert.equal(g.player.energy,3);
});
test('switching attacks or holding Space cancels the automatic pound approach',()=>{
  for(const action of [g=>g.setAttack('bite'),g=>g.setSpace(true)]){
    const g=setup(),target=nearTarget(g,18);g.updateEnemies=()=>{};
    g.setAttack('pound');g.select(target.id);advance(g,.1);assert.ok(g.approachingPound);
    action(g);const stopped={x:g.player.x,z:g.player.z};advance(g,.5);
    assert.equal(g.path.length,0);assert.equal(distance(g.player,stopped),0);assert.equal(g.jump,null);assert.equal(g.player.energy,3);
  }
});
test('human grabs are telegraphed and can be dodged, but a completed grab captures',()=>{
  const g=setup(),e=nearTarget(g,2);g.cooldown=100;e.cooldown=0;g.update(.025);assert.equal(e.state,'grab');assert.equal(g.mode,'playing');
  g.player.x=8;advance(g,1.2);assert.equal(g.mode,'playing');
  g.player.x=e.x;g.player.z=e.z+1;advance(g,3);assert.equal(g.mode,'dead');
});
test('checkpoint retry restores defeated-enemy snapshot and energy',()=>{
  const g=setup();g.defeat(g.enemies[0]);g.player.z=g.config.checkpoint.z-.1;g.update(.025);assert.equal(g.checkpointReached,true);
  g.defeat(g.enemies[1]);g.player.energy=0;g.lose('capture');g.retry();
  assert.equal(g.player.z,g.config.checkpoint.z-1);assert.equal(g.player.energy,3);assert.equal(g.enemies[0].hp,0);assert.equal(g.enemies[1].hp,1);
});
test('pole target survives visibility clearing and clears the level on arrival',()=>{
  const g=setup();g.player.x=0;g.player.z=g.config.goal.z+2;g.select('goal');g.setVisibility([]);assert.equal(g.targetId,'goal');
  advance(g,2.3);assert.equal(g.level,1);assert.equal(g.mode,'playing');
});
test('walking into volcano launches to cloud boss without spending health or energy',()=>{
  const g=setup();g.load(2);g.player.z=g.config.goal.z+1;g.update(.025);assert.equal(g.phase,'eruption');
  advance(g,3.3);assert.equal(g.bossArena,true);assert.equal(g.enemies[0].kind,'boss');assert.equal(g.player.hits,0);assert.equal(g.player.energy,3);
});
test('boss squeeze removes exactly a third, protects the snake, and knocks boss down',()=>{
  const g=setup({boss:true}),boss=nearTarget(g,2);boss.state='windup';boss.timer=.01;g.select(boss.id);g.setSpace(true);
  advance(g,2.1);assert.equal(boss.hp,60);assert.equal(boss.threshold,1);assert.ok(boss.knock>0);assert.equal(g.player.hits,0);
  g.setSpace(false);g.player.x=10;advance(g,3.2);assert.equal(boss.knock<=0,true);
});
test('boss survives 19 club hits, loses on the twentieth, and retries at volcano checkpoint',()=>{
  const g=setup({boss:true}),boss=g.enemies[0];g.cooldown=100;
  for(let i=1;i<=20;i++){
    boss.x=0;boss.z=0;boss.heading=0;boss.state='windup';boss.timer=.001;boss.blind=0;boss.knock=0;
    g.player.x=0;g.player.z=3;g.player.invulnerable=0;g.update(.025);
    assert.equal(g.player.hits,i);assert.equal(g.mode,i<20?'playing':'dead');
  }
  g.retry();assert.equal(g.bossArena,false);assert.equal(g.level,2);assert.equal(g.player.z,g.config.checkpoint.z-1);assert.equal(g.player.energy,3);
});
test('boss falls at both thresholds and defeat wins the game',()=>{
  const g=setup({boss:true}),boss=g.enemies[0];g.damageBoss(30);assert.equal(boss.threshold,1);
  g.damageBoss(30);assert.equal(boss.threshold,2);g.damageBoss(30);assert.equal(g.mode,'won');
});
test('mouse chase catches reachable food rather than following forever',()=>{
  const g=setup(),m=g.mice[0];m.x=0;m.z=g.player.z-3;g.select(m.id);advance(g,2);
  assert.equal(m.eaten,true);assert.equal(g.chasingMouse,false);assert.ok(distance(g.player,m)<1.3);
});

test('the old finish location no longer clears any extended level',()=>{
  const g=setup();
  for(let i=0;i<3;i++){
    g.load(i);g.updateEnemies=()=>{};g.player.z=-27;g.targetId=i<2?'goal':null;g.update(.025);
    assert.equal(g.level,i);assert.equal(g.phase,'normal');assert.equal(g.bossArena,false);
  }
});

test('food keeps appearing near the player at both ends of the extended route',()=>{
  const g=setup();
  for(const z of [200,-200]){
    g.player.z=z;g.foodTimer=4;g.update(.025);
    assert.ok(g.mice.length>0&&g.mice.length<=6);
    assert.ok(g.mice.every(m=>distance(m,g.player)<45));
    assert.ok(g.mice.some(m=>Math.abs(m.z-z)<12));
  }
});

test('the whole extended route is traversable through the checkpoint and onward to each exit',()=>{
  const g=setup();
  for(let level=0;level<3;level++){
    g.load(level);g.mode='playing';g.enemies.forEach(e=>g.defeat(e));
    if(level<2)g.select('goal');else g.move(g.config.goal);
    assert.ok(g.path.length>500,'the movement path must cover the real added distance');
    let checkpoint=false;
    for(let t=0;t<125 && g.level===level && !g.bossArena;t+=.025){g.update(.025);checkpoint ||= g.checkpointReached;}
    assert.ok(checkpoint);
    if(level<2)assert.equal(g.level,level+1);else assert.equal(g.bossArena,true);
  }
});

test('extended scenery sections cover the complete terrain without stretching furniture',()=>{
  for(const level of LEVELS){
    assert.equal(level.sections.length,10);
    for(let i=1;i<level.sections.length;i++)assert.equal(level.sections[i-1]-level.sections[i],64);
    assert.ok(level.obstacles.some(o=>o.z>200));assert.ok(level.obstacles.some(o=>o.z< -200));
    assert.ok(level.obstacles.every(o=>o.d<=7));
  }
});
