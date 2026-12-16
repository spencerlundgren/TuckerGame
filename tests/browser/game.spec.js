import {test,expect} from '@playwright/test';

async function start(page){
  await page.goto('/?test');
  await expect(page.locator('#loading')).toBeHidden();
  await expect(page.locator('#error-message')).toBeHidden();
  await page.getByRole('button',{name:'Enter the backyard'}).click();
  await expect(page.locator('#menu')).toBeHidden();
}
async function point(page,x,z,y=0){
  return page.evaluate(({x,y,z})=>window.__cobra.scene.screenPoint(x,y,z),{x,y,z});
}
async function settleCamera(page){
  await page.waitForFunction(()=>{const{game,scene}=window.__cobra;return Math.abs(scene.camera.position.z-game.player.z-24)<.05&&Math.abs(scene.cameraLook.z-game.player.z+5)<.05;});
}
async function clickGround(page,x,z){
  const p=await point(page,x,z);expect(p.visible).toBeTruthy();await page.mouse.click(p.x,p.y);
}
async function clickEntity(page,id){
  await page.waitForFunction(id=>{const{game,scene}=window.__cobra;const e=[...game.enemies,...game.mice].find(e=>e.id===id),root=scene.entityMeshes.get(id);return root?.visible&&e&&Math.hypot(root.position.x-e.x,root.position.z-e.z)<.2;},id);
  const p=await page.evaluate(id=>{const{game,scene}=window.__cobra;const e=[...game.enemies,...game.mice].find(e=>e.id===id);return scene.screenPoint(e.x,e.kind==='human'?1.6:e.kind==='boss'?2.2:.4,e.z);},id);
  expect(p.visible).toBeTruthy();await page.mouse.dblclick(p.x,p.y,{delay:75});
}

test('renders a playable 3D scene, real mouse movement, camera, keyboard and pause',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await start(page);
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.locator('#level-name')).toHaveText('The backyard');
  const startZ=await page.evaluate(()=>window.__cobra.game.config.spawn.z);
  await clickGround(page,3,startZ-3);
  await expect.poll(()=>page.evaluate(()=>window.__cobra.game.player.x)).toBeGreaterThan(2.5);
  await page.keyboard.press('Digit2');await expect(page.locator('[data-attack="spit"]')).toHaveAttribute('aria-pressed','true');
  await page.keyboard.down('Space');await expect.poll(()=>page.evaluate(()=>window.__cobra.game.space)).toBe(true);await page.keyboard.up('Space');
  await page.locator('#camera-button').click();await expect(page.locator('#camera-label')).toHaveText('Snake view');
  await page.locator('#camera-button').click();await expect(page.locator('#camera-label')).toHaveText('Overhead');
  await page.keyboard.press('Escape');await expect(page.locator('#pause-menu')).toBeVisible();
  const clock=await page.evaluate(()=>window.__cobra.game.clock);await page.waitForTimeout(200);expect(await page.evaluate(()=>window.__cobra.game.clock)).toBe(clock);
  await page.getByRole('button',{name:'Resume the hunt'}).click();await expect(page.locator('#pause-menu')).toBeHidden();
  expect(errors).toEqual([]);
});

test('double-click really hunts food and targets a person without chasing them',async({page})=>{
  await start(page);
  await page.evaluate(()=>{
    const g=window.__cobra.game;g.player.energy=0;const m=g.mice[0];m.x=-2;m.z=g.player.z-2;
    for(const e of g.enemies){e.x=10;e.z=g.config.goal.z+2;}
  });
  await clickEntity(page,'mouse-0');
  await expect.poll(()=>page.evaluate(()=>window.__cobra.game.mice[0].eaten),{timeout:10000}).toBe(true);
  await expect.poll(()=>page.evaluate(()=>window.__cobra.game.player.energy)).toBe(1);
  await page.evaluate(()=>{const g=window.__cobra.game;const e=g.enemies[0];e.x=g.player.x;e.z=g.player.z-6;});
  await clickEntity(page,'human-0');
  await expect.poll(()=>page.evaluate(()=>window.__cobra.game.targetId)).toBe('human-0');
  expect(await page.evaluate(()=>window.__cobra.game.path.length)).toBe(0);
  await expect.poll(()=>page.evaluate(()=>window.__cobra.game.enemies[0].hp),{timeout:15000}).toBe(0);
});

test('hold Space squeezes a selected human and real pound animation defeats a target',async({page})=>{
  await start(page);
  await page.evaluate(()=>{const g=window.__cobra.game;for(const e of g.enemies){e.x=10;e.z=g.config.goal.z+2;}const e=g.enemies[0];e.x=g.player.x;e.z=g.player.z-2.3;g.cooldown=0;g.setAttack('spit');});
  await clickEntity(page,'human-0');await page.keyboard.down('Space');
  await expect.poll(()=>page.evaluate(()=>window.__cobra.game.squeeze!==null)).toBe(true);
  await expect.poll(()=>page.evaluate(()=>window.__cobra.game.enemies[0].hp),{timeout:10000}).toBe(0);
  await page.keyboard.up('Space');
  await page.evaluate(()=>{const g=window.__cobra.game;g.player.energy=3;g.cooldown=0;const e=g.enemies[1];e.x=g.player.x;e.z=g.player.z-6;});
  await page.keyboard.press('Digit3');await clickEntity(page,'human-1');
  await expect.poll(()=>page.evaluate(()=>window.__cobra.game.player.y),{timeout:5000}).toBeGreaterThan(1);
  await expect.poll(()=>page.evaluate(()=>window.__cobra.game.enemies[1].hp),{timeout:10000}).toBe(0);
  await expect(page.locator('#error-message')).toBeHidden();
});

test('all worlds render, the volcano launches to clouds, and boss defeat shows victory',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await start(page);
  // Use the actual level-clear transition, shortening only the travel to the pole.
  for(let level=0;level<2;level++){
    await page.evaluate(()=>{const g=window.__cobra.game;g.enemies.forEach(e=>g.defeat(e));g.player.x=0;g.player.z=g.config.goal.z+3;g.path=[];});
    await settleCamera(page);
    const goal=await page.evaluate(()=>window.__cobra.game.config.goal);
    const p=await point(page,goal.x,goal.z,2);await page.mouse.dblclick(p.x,p.y,{delay:75});
    await expect.poll(()=>page.evaluate(()=>window.__cobra.game.level),{timeout:15000}).toBe(level+1);
  }
  await expect(page.locator('#level-name')).toHaveText('Into the volcano');
  await page.evaluate(()=>{const g=window.__cobra.game;g.enemies.forEach(e=>g.defeat(e));g.player.x=0;g.player.z=g.config.goal.z+4;g.path=[];});
  const crater=await page.evaluate(()=>window.__cobra.game.config.goal);
  await settleCamera(page);await clickGround(page,crater.x,crater.z);
  await expect.poll(()=>page.evaluate(()=>window.__cobra.game.bossArena),{timeout:15000}).toBe(true);
  await expect(page.locator('#boss-hud')).toBeVisible();await expect(page.locator('#life-display')).toContainText('20 / 20');
  await page.evaluate(()=>{const g=window.__cobra.game;g.damageBoss(30);g.damageBoss(30);g.damageBoss(30);});
  await expect(page.locator('#end-title')).toHaveText('Small snake. Big escape.');
  expect(errors).toEqual([]);
});

test('pound approaches its range boundary and covers the remaining distance in the air',async({page})=>{
  await start(page);
  await page.evaluate(()=>{
    const g=window.__cobra.game;g.updateEnemies=()=>{};g.cooldown=0;
    for(const e of g.enemies){e.x=10;e.z=g.config.goal.z+2;}
    g.enemies[0].x=0;g.enemies[0].z=g.player.z-18;
  });
  await page.keyboard.press('Digit3');
  await expect.poll(()=>page.evaluate(()=>window.__cobra.scene.poundRangeRing.visible)).toBe(true);
  await clickEntity(page,'human-0');
  await expect.poll(()=>page.evaluate(()=>window.__cobra.game.jump!==null),{timeout:10000,intervals:[50,100]}).toBe(true);
  const launch=await page.evaluate(()=>{
    const g=window.__cobra.game;return {start:g.jump.start,target:{x:g.enemies[0].x,z:g.enemies[0].z},energy:g.player.energy};
  });
  const distance=Math.hypot(launch.start.x-launch.target.x,launch.start.z-launch.target.z);
  expect(distance).toBeGreaterThan(11.5);expect(distance).toBeLessThanOrEqual(12);
  expect(launch.start.z).toBeLessThan(await page.evaluate(()=>window.__cobra.game.config.spawn.z));expect(launch.energy).toBe(1);
  await expect.poll(()=>page.evaluate(()=>window.__cobra.game.player.y),{timeout:5000,intervals:[50,100]}).toBeGreaterThan(6);
  const air=await page.evaluate(()=>{const p=window.__cobra.game.player;return{x:p.x,z:p.z};});
  expect(Math.hypot(air.x-launch.start.x,air.z-launch.start.z)).toBeGreaterThan(3);
  expect(Math.hypot(air.x-launch.target.x,air.z-launch.target.z)).toBeGreaterThan(3);
  await expect.poll(()=>page.evaluate(()=>window.__cobra.game.enemies[0].hp),{timeout:10000}).toBe(0);
});

test('boss hit, checkpoint retry, and narrow-screen menus work',async({page})=>{
  await start(page);
  await page.evaluate(()=>{const g=window.__cobra.game;g.load(2,{boss:true,checkpoint:{level:2,defeated:['human-0']}});g.player.hits=19;g.player.x=0;g.player.z=3;const b=g.enemies[0];b.x=0;b.z=0;b.heading=0;b.state='windup';b.timer=.01;});
  await expect(page.locator('#end-menu')).toBeVisible();await page.getByRole('button',{name:'Retry level'}).click();
  await expect(page.locator('#level-name')).toHaveText('Into the volcano');
  expect(await page.evaluate(()=>window.__cobra.game.player.z)).toBe(await page.evaluate(()=>window.__cobra.game.config.checkpoint.z-1));
  await expect(page.locator('#checkpoint-status')).toContainText('secured');
  await page.setViewportSize({width:700,height:780});await page.keyboard.press('Escape');
  await expect(page.getByRole('button',{name:'Resume the hunt'})).toBeInViewport();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
});

test('extended worlds retain scenery, movement, and collectors near the midpoint and finish',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await start(page);
  for(let level=0;level<3;level++){
    await page.evaluate(level=>{const g=window.__cobra.game;g.load(level);g.updateEnemies=()=>{};},level);
    const layout=await page.evaluate(()=>{const g=window.__cobra.game;return {count:g.enemies.length,start:g.config.spawn.z,goal:g.config.goal.z,checkpoint:g.config.checkpoint.z};});
    expect(layout.count).toBe(18);expect(layout.start-layout.goal).toBe(530);
    for(const z of [layout.checkpoint+10,layout.goal+12]){
      await page.evaluate(z=>{const g=window.__cobra.game;g.player.x=0;g.player.z=z;g.path=[];},z);
      await settleCamera(page);
      const sceneState=await page.evaluate(()=>{const{game,scene}=window.__cobra;return{chunks:scene.sceneryChunks.filter(c=>c.visible).length,checkpointZ:scene.checkpointGroup.position.z,collectorVisible:scene.entityMeshes.get('human-17').visible};});
      expect(sceneState.chunks).toBeGreaterThan(0);expect(sceneState.chunks).toBeLessThanOrEqual(3);expect(sceneState.checkpointZ).toBe(layout.checkpoint);
      if(z===layout.goal+12)expect(sceneState.collectorVisible).toBe(true);
      await clickGround(page,0,z-3);
      await expect.poll(()=>page.evaluate(()=>window.__cobra.game.player.z)).toBeLessThan(z-2);
    }
    await expect(page.locator('#route-progress')).toContainText('Escape route');
  }
  expect(errors).toEqual([]);
});

test('music produces audio, switches themes, mutes independently, and stops on pause or game over',async({page})=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await start(page);
  await page.evaluate(()=>{const g=window.__cobra.game;g.enemies.forEach(e=>g.defeat(e));});
  const musicVoices=()=>page.evaluate(()=>[...window.__cobra.audio.voices].filter(v=>v.bus==='music').length);
  async function musicLevel(){
    return page.evaluate(async()=>{
      const audio=window.__cobra.audio,analyser=audio.context.createAnalyser();
      analyser.fftSize=1024;audio.musicGain.connect(analyser);
      const samples=new Float32Array(analyser.fftSize);let peak=0;
      try{
        for(let i=0;i<10;i++){
          await new Promise(resolve=>setTimeout(resolve,40));analyser.getFloatTimeDomainData(samples);
          peak=Math.max(peak,Math.sqrt(samples.reduce((sum,v)=>sum+v*v,0)/samples.length));
        }
      }finally{audio.musicGain.disconnect(analyser);analyser.disconnect();}
      return peak;
    });
  }
  await expect(page.locator('#music-button')).toHaveAttribute('aria-pressed','true');
  await expect.poll(()=>page.evaluate(()=>window.__cobra.audio.context?.state)).toBe('running');
  await expect.poll(musicVoices).toBeGreaterThan(0);
  expect(await musicLevel()).toBeGreaterThan(.001);

  await page.locator('#music-button').click();
  await expect(page.locator('#music-button')).toHaveText('Music off');
  await expect.poll(musicVoices).toBe(0);
  await page.locator('#sound-button').click();await expect(page.locator('#sound-button')).toHaveText('Effects on');
  expect(await musicLevel()).toBeLessThan(.0001);
  expect(await page.evaluate(()=>window.__cobra.audio.musicTimer)).toBeNull();
  await page.locator('#music-button').click();await expect.poll(musicVoices).toBeGreaterThan(0);

  await page.keyboard.press('Escape');await expect.poll(musicVoices).toBe(0);
  expect(await page.evaluate(()=>window.__cobra.audio.musicTimer)).toBeNull();
  await page.getByRole('button',{name:'Resume the hunt'}).click();await expect.poll(musicVoices).toBeGreaterThan(0);
  for(const [level,boss,theme]of [[1,false,'house'],[2,false,'volcano'],[2,true,'boss']]){
    await page.evaluate(({level,boss})=>window.__cobra.game.load(level,{boss}),{level,boss});
    await expect.poll(()=>page.evaluate(()=>window.__cobra.audio.theme)).toBe(theme);
    expect(await musicLevel()).toBeGreaterThan(.001);
  }
  await page.evaluate(()=>window.__cobra.game.lose('club'));
  await expect(page.locator('#end-menu')).toBeVisible();await expect.poll(musicVoices).toBe(0);
  await page.getByRole('button',{name:'Retry level'}).click();await expect.poll(musicVoices).toBeGreaterThan(0);
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));await expect.poll(musicVoices).toBe(0);
  await page.getByRole('button',{name:'Resume the hunt'}).click();await expect.poll(musicVoices).toBeGreaterThan(0);
  await page.evaluate(()=>window.__cobra.audio.destroy());
  expect(await page.evaluate(()=>window.__cobra.audio.context.state)).toBe('closed');
  expect(await page.evaluate(()=>window.__cobra.audio.musicTimer)).toBeNull();
  expect(errors).toEqual([]);
});
