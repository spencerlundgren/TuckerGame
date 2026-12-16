import { distance, clamp, blocked, findPath } from './navigation.js';

const BASE_LEVELS = [
  { name: 'The backyard', subtitle: 'Stay low. They’re looking for your venom.', bounds: { x: 14, z: 32 },
    obstacles: [{x:-9,z:12,w:5,d:6,type:'shed'},{x:9,z:-9,w:5,d:4,type:'planter'},{x:-8,z:-18,w:5,d:3,type:'bench'}],
    humans: [{x:1,z:15},{x:-3,z:-4},{x:3,z:-20}], goal: {x:0,z:-27}, mice: [{x:-4,z:22},{x:5,z:14},{x:-5,z:4},{x:5,z:-13},{x:-4,z:-23}] },
  { name: 'Inside the house', subtitle: 'Quiet floors. Unwelcome footsteps.', bounds: { x: 12, z: 32 },
    obstacles: [{x:-7,z:15,w:5,d:7,type:'sofa'},{x:7,z:3,w:5,d:5,type:'table'},{x:-7,z:-12,w:5,d:5,type:'cabinet'},{x:7,z:-22,w:4,d:5,type:'chair'},
      ...[8,-10].flatMap(z=>[-1,1].map(side=>({x:side*8.15,z,w:7.7,d:.5,type:'partition'})))],
    humans: [{x:2,z:15},{x:-2,z:-5},{x:3,z:-21}], goal:{x:0,z:-27}, mice:[{x:4,z:22},{x:-3,z:10},{x:4,z:0},{x:-4,z:-5},{x:3,z:-24}] },
  { name: 'Into the volcano', subtitle: 'The fire below is your way to the sky.', bounds:{x:14,z:32},
    obstacles:[{x:-9,z:15,w:5,d:5,type:'rock'},{x:9,z:-5,w:4,d:6,type:'rock'},{x:-8,z:-15,w:5,d:4,type:'rock'}],
    humans:[{x:1,z:15},{x:-2,z:-5},{x:4,z:-19}],goal:{x:0,z:-27},mice:[{x:-4,z:23},{x:5,z:10},{x:-4,z:1},{x:4,z:-11},{x:-3,z:-21}] },
];

export const LEVEL_LENGTH_MULTIPLIER = 10;
export const COLLECTORS_PER_LEVEL = 18;
export const LEVELS = BASE_LEVELS.map((level, index) => {
  const spawn = {x:0,z:26 * LEVEL_LENGTH_MULTIPLIER};
  const goal = {x:level.goal.x,z:level.goal.z * LEVEL_LENGTH_MULTIPLIER};
  const sections = Array.from({length:LEVEL_LENGTH_MULTIPLIER}, (_, i) =>
    (LEVEL_LENGTH_MULTIPLIER - 1) * level.bounds.z - i * level.bounds.z * 2);
  return {
    ...level,
    bounds:{...level.bounds,z:level.bounds.z * LEVEL_LENGTH_MULTIPLIER},
    spawn, goal, checkpoint:{x:0,z:(spawn.z + goal.z) / 2}, sections,
    obstacles:sections.flatMap((offset, section) => level.obstacles.map(o => ({...o,z:o.z+offset,section}))),
    humans:Array.from({length:COLLECTORS_PER_LEVEL}, (_, i) => ({
      x:[1,-3,3,-2,2,0][(i + index) % 6],
      z:spawn.z - 11 - i * (spawn.z - goal.z - 21) / (COLLECTORS_PER_LEVEL - 1),
    })),
    mice:level.mice.map((mouse, i) => ({...mouse,z:spawn.z - 4 - i * 7})),
  };
});

export class Game {
  constructor({ random = Math.random } = {}) {
    this.random = random;
    this.listeners = [];
    this.mode = 'menu';
    this.level = 0;
    this.clock = 0;
    this.attack = 'bite';
    this.space = false;
    this.events = [];
    this.load(0);
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }
  drainEvents() { return this.events.splice(0); }
  get config() { return LEVELS[this.level]; }
  get bounds() { return this.bossArena ? {x:14,z:14} : this.config.bounds; }
  get obstacles() { return this.bossArena ? [] : this.config.obstacles; }
  get target() { return this.enemies.find(e => e.id === this.targetId) || this.mice.find(m => m.id === this.targetId); }
  attackRange(target=this.target) { return {bite:2.8,spit:13,pound:12}[this.attack]+(target?.kind==='boss'?1.3:0); }

  load(level, { checkpoint = null, boss = false } = {}) {
    this.level = level;
    this.bossArena = boss;
    this.phase = 'normal';
    this.phaseTimer = 0;
    this.revision = (this.revision || 0) + 1;
    this.player = {x:0,z:boss ? 10 : checkpoint ? this.config.checkpoint.z - 1 : this.config.spawn.z,y:0,heading:Math.PI,energy:3,hits:0,invulnerable:0,coil:0};
    this.path = [];
    this.destination = null;
    this.targetId = null;
    this.space = false;
    this.cooldown = .5;
    this.squeeze = null;
    this.jump = null;
    this.approachingPound = false;
    this.lastPoundRepath = -Infinity;
    this.checkpoint = checkpoint;
    this.checkpointReached = Boolean(checkpoint);
    this.foodTimer = 0;
    this.spawnCount = 0;
    this.visibleIds = null;
    this.enemies = boss ? [{id:'boss',kind:'boss',x:0,z:-5,hp:90,maxHp:90,state:'idle',timer:1.5,cooldown:1.2,threshold:0,blind:0,knock:0,heading:0}]
      : this.config.humans.map((p,i) => ({...p,home:{...p},id:`human-${i}`,kind:'human',hp:1,maxHp:1,state:'idle',timer:0,cooldown:.5,blind:0,knock:0,venom:0,heading:0}));
    if (checkpoint) for (const enemy of this.enemies) if (checkpoint.defeated.includes(enemy.id)) { enemy.hp=0; enemy.state='defeated'; }
    this.mice = [];
    const locations = boss ? [{x:-10,z:7},{x:10,z:5},{x:-10,z:-6},{x:10,z:-7},{x:0,z:11}] : this.config.mice;
    for (const p of locations) this.addMouse(p);
    this.emit('world', {level,boss});
  }

  start() { this.load(0); this.mode='playing'; this.emit('message',{text:'Find the pole. Eat mice. Don’t get caught.'}); }
  pause() { if (this.mode==='playing') { this.mode='paused'; this.space=false; this.endSqueeze(); } }
  resume() { if (this.mode==='paused') this.mode='playing'; }
  retry() {
    if (this.mode==='won') { this.start(); return; }
    const cp = this.checkpoint;
    this.load(this.level,{checkpoint:cp});
    this.mode='playing';
    this.emit('message',{text:cp ? 'Back at the checkpoint. Another chance.' : 'Another chance. Trust your instincts.'});
  }
  setAttack(type) {
    if (!['bite','spit','pound'].includes(type)) return;
    if (type!=='pound') this.stopPoundApproach();
    this.attack=type; this.emit('selection',{attack:type});
  }
  stopPoundApproach() {
    if (this.approachingPound) { this.path=[]; this.destination=null; }
    this.approachingPound=false;
  }
  setSpace(held) {
    this.space = held && this.mode==='playing' && this.phase==='normal';
    if (this.space) { this.stopPoundApproach(); this.path=[]; this.destination=null; }
    else this.endSqueeze();
  }
  setVisibility(ids) {
    this.visibleIds = new Set(ids);
    if (this.targetId && this.targetId!=='goal' && !this.visibleIds.has(this.targetId) && !this.jump && !this.squeeze) {
      this.targetId=null;
      this.stopPoundApproach();
      if (this.chasingMouse) { this.path=[]; this.destination=null; }
      this.chasingMouse=false;
    }
  }
  move(point) {
    if (this.mode!=='playing' || this.phase!=='normal' || this.jump) return;
    this.space=false; this.endSqueeze();
    const end = {x:clamp(point.x,-this.bounds.x+1,this.bounds.x-1),z:clamp(point.z,-this.bounds.z+1,this.bounds.z-1)};
    const path = findPath(this.player,end,this.bounds,this.obstacles);
    if (!path.length) { this.emit('message',{text:'That spot is blocked. Try the open ground.'}); return; }
    this.stopPoundApproach();
    this.path=path; this.destination=end;
    if (this.target?.kind==='mouse') this.targetId=null;
    this.chasingMouse=false;
    this.emit('move',{...end});
  }
  select(id) {
    if (this.mode!=='playing' || this.phase!=='normal' || this.jump) return;
    if (id==='goal' && !this.bossArena && this.level<2) {
      this.move(this.config.goal);
      this.targetId='goal';
      return;
    }
    const entity = [...this.enemies,...this.mice].find(e=>e.id===id);
    if (!entity || entity.hp===0 || entity.eaten) return;
    this.endSqueeze();
    this.stopPoundApproach();
    this.targetId=id; this.path=[]; this.destination=null;
    this.chasingMouse=entity.kind==='mouse';
    if (this.chasingMouse) this.space=false;
    this.emit('target',{id});
  }
  addMouse(p) {
    this.mice.push({...p,id:`mouse-${this.spawnCount++}`,kind:'mouse',hp:1,heading:this.random()*Math.PI*2,turn:this.random()*2,eaten:false,speed:.55+this.random()*.35});
  }
  update(dt) {
    if (this.mode!=='playing') return;
    dt = Math.min(dt,.05);
    this.clock+=dt;
    this.cooldown=Math.max(0,this.cooldown-dt);
    this.player.invulnerable=Math.max(0,this.player.invulnerable-dt);
    if (this.phase==='eruption') {
      this.phaseTimer+=dt;
      this.player.y=Math.sin(Math.min(1,this.phaseTimer/3.2)*Math.PI/2)*32;
      if (this.phaseTimer>3.2) {
        const checkpoint=this.checkpoint || {defeated:[],level:this.level};
        this.load(2,{boss:true,checkpoint});
        this.emit('message',{text:'The Cloud Guardian. Dodge the club. Find your opening.'});
      }
      return;
    }
    if (this.phase==='advance') {
      this.phaseTimer+=dt;
      this.player.coil=Math.min(1,this.phaseTimer*1.5);
      if (this.phaseTimer>1.4) { this.load(this.level+1); this.emit('message',{text:`Chapter ${this.level+1}: ${this.config.name}`}); }
      return;
    }
    this.updateMice(dt);
    if (this.jump) this.updateJump(dt);
    else {
      if (this.space) {
        this.player.coil=Math.min(1,this.player.coil+dt*4);
        this.updateSqueeze(dt);
      } else {
        this.player.coil=Math.max(0,this.player.coil-dt*4);
        this.updateMovement(dt);
        if (!this.path.length && !this.chasingMouse) this.updateAttack();
      }
    }
    this.updateEnemies(dt);
    if (this.mode!=='playing') return;
    if (!this.bossArena) this.updateProgress();
    this.foodTimer+=dt;
    if (this.foodTimer>3.5) {
      this.foodTimer=0;
      // Recycle food left far behind so the six-mouse budget follows the player
      // through the entire extended route, rather than filling up at the start.
      this.mice=this.mice.filter(m=>!m.eaten && (this.bossArena || distance(m,this.player)<45 || m.id===this.targetId));
      if (this.mice.length>=6) return;
      let p;
      for(let i=0;i<20;i++) {
        p={x:(this.random()-.5)*(this.bounds.x*2-5),z:this.bossArena?(this.random()-.5)*22:clamp(this.player.z+(this.random()-.5)*24,-this.bounds.z+5,this.bounds.z-5)};
        if (this.bossArena) p.x=(this.random()<.5?-1:1)*(9+this.random()*2);
        if(!blocked(p,this.obstacles)) { this.addMouse(p); break; }
      }
      // Keep long sessions bounded; eaten objects have no further gameplay state.
      this.mice=this.mice.filter(m=>!m.eaten);
    }
  }
  updateMovement(dt) {
    const target=this.target;
    if (this.approachingPound && (this.attack!=='pound' || !target || target.hp<=0 || this.player.energy<2)) this.stopPoundApproach();
    // A pound order approaches only to leap range. Explicit ground movement still
    // postpones attacks, so it is never mistaken for this automatic approach.
    if (this.attack==='pound' && target && target.kind!=='mouse' && target.hp>0 && this.player.energy>=2 && (this.approachingPound || !this.path.length)) {
      if (distance(this.player,target)<=this.attackRange(target)) this.stopPoundApproach();
      else {
        this.approachingPound=true;
        if (!this.path.length || this.clock-this.lastPoundRepath>.35) {
          this.path=findPath(this.player,target,this.bounds,this.obstacles);
          this.lastPoundRepath=this.clock;
        }
      }
    }
    if (this.chasingMouse && target && !target.eaten) {
      if (distance(this.player,target)<1.2) { this.eat(target); return; }
      if (!this.path.length || this.clock-(this.lastRepath || 0)>.45) {
        this.path=findPath(this.player,target,this.bounds,this.obstacles);
        this.lastRepath=this.clock;
      }
    }
    if (!this.path.length) { this.destination=null; return; }
    const point=this.path[0], d=distance(this.player,point), speed=6.4;
    if(d<speed*dt) {this.player.x=point.x;this.player.z=point.z;this.path.shift();}
    else {
      this.player.heading=Math.atan2(point.x-this.player.x,point.z-this.player.z);
      this.player.x+=(point.x-this.player.x)/d*speed*dt;
      this.player.z+=(point.z-this.player.z)/d*speed*dt;
    }
    if(!this.path.length) this.destination=null;
  }
  eat(mouse) {
    mouse.eaten=true; this.player.energy=Math.min(3,this.player.energy+1);
    this.targetId=null;this.chasingMouse=false;this.path=[];this.destination=null;
    this.emit('eat',{x:mouse.x,z:mouse.z});
  }
  updateMice(dt) {
    for(const mouse of this.mice) {
      if(mouse.eaten) continue;
      mouse.turn-=dt;
      const d=distance(mouse,this.player), flee=d<4;
      if(flee) mouse.heading=Math.atan2(mouse.x-this.player.x,mouse.z-this.player.z);
      else if(mouse.turn<0) {mouse.turn=1+this.random()*3;mouse.heading+=(this.random()-.5)*2.5;}
      // Food is catchable: its fleeing speed stays below the cobra's speed.
      const speed=flee?3.1:mouse.speed;
      const p={x:mouse.x+Math.sin(mouse.heading)*speed*dt,z:mouse.z+Math.cos(mouse.heading)*speed*dt};
      if(Math.abs(p.x)>this.bounds.x-1.5 || Math.abs(p.z)>this.bounds.z-1.5 || blocked(p,this.obstacles,.3)) mouse.heading+=Math.PI*.75;
      else {mouse.x=p.x;mouse.z=p.z;}
    }
  }
  updateAttack() {
    const target=this.target;
    if(!target || target.kind==='mouse' || target.hp<=0 || this.cooldown>0 || this.squeeze) return;
    const d=distance(this.player,target), range=this.attackRange(target);
    if(d>range) return;
    this.player.heading=Math.atan2(target.x-this.player.x,target.z-this.player.z);
    if(this.attack==='bite') {
      this.cooldown=1.15;
      if(target.kind==='boss') this.damageBoss(6);
      else {if(!target.venom)target.venom=1.2;target.blind=Math.max(target.blind,1.3);target.state='poisoned';}
      this.emit('bite',{x:target.x,z:target.z});
    } else if(this.attack==='spit') {
      this.cooldown=2.2;
      target.blind=2.7;
      if(target.state==='windup' || target.state==='grab') {target.state='idle';target.timer=0;target.cooldown=1.5;}
      this.emit('spit',{from:{x:this.player.x,z:this.player.z},to:{x:target.x,z:target.z}});
    } else if(this.player.energy>=2) {
      this.stopPoundApproach();
      this.player.energy-=2;this.cooldown=3;
      this.jump={targetId:target.id,start:{x:this.player.x,z:this.player.z},elapsed:0,duration:1.1};
      this.emit('jump');
    }
  }
  updateJump(dt) {
    const jump=this.jump;
    jump.elapsed+=dt;
    const t=clamp(jump.elapsed/jump.duration,0,1), target=this.enemies.find(e=>e.id===jump.targetId);
    const end=target || jump.start;
    this.player.x=jump.start.x+(end.x-jump.start.x)*t;
    this.player.z=jump.start.z+(end.z-jump.start.z)*t;
    this.player.y=Math.sin(t*Math.PI)*8;
    if(t>=1) {
      this.player.y=0;this.jump=null;
      if(target?.hp>0) {
        if(target.kind==='boss') this.damageBoss(18);
        else this.defeat(target);
      }
      for(const enemy of this.enemies) if(enemy!==target && enemy.hp>0 && distance(enemy,this.player)<6) {enemy.knock=3;enemy.state='down';enemy.timer=0;}
      this.emit('pound',{x:this.player.x,z:this.player.z});
    }
  }
  updateSqueeze(dt) {
    const target=this.target;
    if(!this.squeeze) {
      if(!target || target.kind==='mouse' || target.hp<=0 || target.knock>0 || this.cooldown>0 || distance(this.player,target)>(target.kind==='boss'?3.8:2.7)) return;
      if(this.player.energy<1) return;
      this.player.energy-=1;
      this.squeeze={id:target.id,elapsed:0};
      this.emit('squeeze');
    }
    const enemy=this.enemies.find(e=>e.id===this.squeeze.id);
    if(!enemy || enemy.hp<=0) {this.endSqueeze();return;}
    const needed=Math.min(dt,2-this.squeeze.elapsed)*.5;
    if(this.player.energy+1e-7<needed) {this.player.energy=0;this.endSqueeze();this.cooldown=.5;return;}
    this.player.energy=Math.max(0,this.player.energy-needed);
    this.squeeze.elapsed+=dt;
    this.player.x=enemy.x;this.player.z=enemy.z;
    if(this.squeeze.elapsed>=2-1e-7) {
      if(enemy.kind==='boss') this.damageBoss(30);
      else this.defeat(enemy);
      this.endSqueeze();this.cooldown=1;
    }
  }
  endSqueeze() { this.squeeze=null; }
  defeat(enemy) {
    enemy.hp=0;enemy.state='defeated';enemy.timer=0;
    if(this.targetId===enemy.id) {this.targetId=null;this.stopPoundApproach();}
    this.emit('defeat',{id:enemy.id,x:enemy.x,z:enemy.z});
  }
  damageBoss(amount) {
    const boss=this.enemies.find(e=>e.kind==='boss');
    if(!boss || boss.hp<=0) return;
    boss.hp=Math.max(0,boss.hp-amount);
    if(boss.hp<=0) {this.mode='won';this.space=false;this.emit('win');return;}
    const threshold=boss.hp<=30?2:boss.hp<=60?1:0;
    if(threshold>boss.threshold) {boss.threshold=threshold;boss.knock=3;boss.state='down';boss.timer=0;this.emit('boss-down');}
  }
  moveEnemy(enemy, destination, speed, dt) {
    if(enemy.route?.length && distance(enemy.route.at(-1),destination)<2 && (enemy.routeUntil||0)>this.clock) {
      if(distance(enemy,enemy.route[0])<.5)enemy.route.shift();
      if(enemy.route.length)destination=enemy.route[0];
    }
    const d=distance(enemy,destination);
    if(d<.1) return;
    const dx=(destination.x-enemy.x)/d*speed*dt,dz=(destination.z-enemy.z)/d*speed*dt;
    const p={x:enemy.x+dx,z:enemy.z+dz};
    enemy.heading=Math.atan2(destination.x-enemy.x,destination.z-enemy.z);
    if(!blocked(p,this.obstacles,.6)) {enemy.x=p.x;enemy.z=p.z;}
    else if(!blocked({x:enemy.x+dx,z:enemy.z},this.obstacles,.6)) enemy.x+=dx;
    else if(!blocked({x:enemy.x,z:enemy.z+dz},this.obstacles,.6)) enemy.z+=dz;
    if(blocked(p,this.obstacles,.6) && (enemy.nextRoute||0)<this.clock) {
      enemy.route=findPath(enemy,destination,this.bounds,this.obstacles);
      enemy.routeUntil=this.clock+2;enemy.nextRoute=this.clock+.7;
    }
  }
  updateEnemies(dt) {
    for(const enemy of this.enemies) {
      if(enemy.hp<=0) {enemy.timer+=dt;continue;}
      enemy.cooldown=Math.max(0,enemy.cooldown-dt);
      if(enemy.venom>0) {enemy.venom-=dt;if(enemy.venom<=0){this.defeat(enemy);continue;}}
      if(enemy.knock>0) {enemy.knock-=dt;if(enemy.knock<=0){enemy.state='idle';enemy.cooldown=.8;}continue;}
      if(this.squeeze?.id===enemy.id) {enemy.state='squeezed';continue;}
      if(enemy.state==='squeezed') enemy.state='idle';
      if(enemy.blind>0) {enemy.blind-=dt;continue;}
      const d=distance(enemy,this.player);
      if(enemy.kind==='boss') {
        if(enemy.state==='windup') {
          enemy.timer-=dt;
          if(enemy.timer<=0) {
            enemy.state='swing';enemy.timer=.42;
            const facing={x:Math.sin(enemy.heading),z:Math.cos(enemy.heading)};
            const toward={x:(this.player.x-enemy.x)/(d||1),z:(this.player.z-enemy.z)/(d||1)};
            if(d<6.2 && facing.x*toward.x+facing.z*toward.z>-.3 && this.player.y<2 && !this.squeeze && this.player.invulnerable<=0) {
              this.player.hits++;this.player.invulnerable=1.5;
              this.emit('hit',{remaining:20-this.player.hits});
              const knock={x:clamp(this.player.x+toward.x*2,-13,13),z:clamp(this.player.z+toward.z*2,-13,13)};
              this.player.x=knock.x;this.player.z=knock.z;
              if(this.player.hits>=20) this.lose('club');
            }
            this.emit('swing');
          }
        } else if(enemy.state==='swing') {
          enemy.timer-=dt;
          if(enemy.timer<=0) {enemy.state='recover';enemy.timer=1.7;}
        } else if(enemy.state==='recover') {
          enemy.timer-=dt;if(enemy.timer<=0) {enemy.state='idle';enemy.cooldown=.4;}
        } else if(d<5.3 && enemy.cooldown<=0) {
          enemy.state='windup';enemy.timer=1.2;
          enemy.heading=Math.atan2(this.player.x-enemy.x,this.player.z-enemy.z);
          this.emit('warning',{boss:true});
        } else if(d>3.8) this.moveEnemy(enemy,this.player,1.7,dt);
      } else {
        if(enemy.state==='grab') {
          enemy.timer-=dt;
          if(enemy.timer<=0) {
            if(d<2.15 && this.player.y<1.8) this.lose('capture');
            enemy.state='idle';enemy.cooldown=1.5;
          }
        } else if(d<12) {
          if(d>3) {enemy.state='walking';this.moveEnemy(enemy,this.player,1.65+this.level*.2,dt);}
          else if(enemy.cooldown<=0) {enemy.state='grab';enemy.timer=1.05;this.emit('warning',{boss:false});}
          else enemy.state='idle';
        } else enemy.state='idle';
        // The final step of a grab closes the gap, but its wind-up remains dodgeable.
        if(enemy.state==='grab' && enemy.timer<.65 && d>1.7) this.moveEnemy(enemy,this.player,3,dt);
      }
    }
  }
  updateProgress() {
    if(!this.checkpointReached && this.player.z<=this.config.checkpoint.z) {
      this.checkpointReached=true;
      this.checkpoint={level:this.level,defeated:this.enemies.filter(e=>e.hp<=0).map(e=>e.id)};
      this.emit('checkpoint');
    }
    if(distance(this.player,this.config.goal)<(this.level===2?3.2:1.5)) {
      if(this.level===2) {
        this.phase='eruption';this.phaseTimer=0;this.path=[];this.targetId=null;this.space=false;this.endSqueeze();
        this.emit('eruption');
      } else if(this.targetId==='goal') {
        this.phase='advance';this.phaseTimer=0;this.path=[];this.targetId=null;
        this.emit('level-clear');
      }
    }
  }
  lose(reason) {
    if(this.mode!=='playing') return;
    this.mode='dead';this.space=false;this.endSqueeze();this.emit('lose',{reason});
  }
}
