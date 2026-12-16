import './style.css';
import { Game } from './game.js';
import { Scene } from './scene.js';
import { Audio } from './audio.js';

const $=id=>document.getElementById(id);
const game=new Game(),audio=new Audio();
let scene,frameId,clickTimer,announcementTimer,flashTimer,previous=performance.now(),previousMode='',previousRevision=-1;
const abort=new AbortController();
const on=(target,event,fn)=>target.addEventListener(event,fn,{signal:abort.signal});

const syncAudio=()=>audio.setScene(game.mode,game.level,game.bossArena);
const activateAudio=()=>audio.activate().catch(()=>announce('Audio is unavailable in this browser.'));
function play(action){action();syncAudio();activateAudio();$('world').focus();}

function announce(text,duration=3500){
  clearTimeout(announcementTimer);$('announcement').textContent=text;$('announcement').classList.add('show');
  announcementTimer=setTimeout(()=>$('announcement').classList.remove('show'),duration);
}

function handleEvents(){
  for(const event of game.drainEvents()){
    scene.handleEvent(event);audio.event(event);
    if(event.type==='message')announce(event.text);
    if(event.type==='checkpoint')announce('Checkpoint reached. Your escape has a second chance.');
    if(event.type==='eat')announce('+1 energy · Mouse caught',1400);
    if(event.type==='level-clear')announce('You made it. Into the next world…',2000);
    if(event.type==='eruption')announce('Trust the fire. You’re going up.',3500);
    if(event.type==='boss-down')announce('The giant mouse is down. This is your opening!',2500);
    if(event.type==='hit'){
      $('hit-flash').style.opacity='.2';clearTimeout(flashTimer);flashTimer=setTimeout(()=>$('hit-flash').style.opacity='0',180);
      announce(`${event.remaining} hits left. Watch the club wind-up.`,1800);
    }
    if(event.type==='lose'){
      $('end-eyebrow').textContent=event.reason==='capture'?'CAPTURED':'KNOCKED OUT';
      $('end-title').textContent=event.reason==='capture'?'The hunt caught up.':'Down, but not done.';
      $('end-description').textContent=game.checkpointReached?'Your checkpoint is safe. Return with full energy and try another route.':'A collector got too close. Dodge the reaching hands, or strike before the grab finishes.';
      $('retry-button').innerHTML='Retry level <span>↗</span>';
    }
    if(event.type==='win'){
      $('end-eyebrow').textContent='THE SKY IS YOURS';$('end-title').textContent='Small snake. Big escape.';
      $('end-description').textContent='From backyard to clouds. The giant mouse has fallen, and your venom is still yours. You made it.';
      $('retry-button').innerHTML='Play again <span>↗</span>';
    }
  }
}

function updateUI(){
  syncAudio();
  if(previousMode!==game.mode){
    $('menu').hidden=game.mode!=='menu';$('pause-menu').hidden=game.mode!=='paused';$('end-menu').hidden=!['dead','won'].includes(game.mode);
    document.body.classList.toggle('playing',game.mode!=='menu');
    if(game.mode==='paused')$('resume-button').focus();
    if(game.mode==='dead'||game.mode==='won')$('retry-button').focus();
    previousMode=game.mode;
  }
  if(previousRevision!==game.revision){
    $('level-label').textContent=game.bossArena?'THE FINAL ENCOUNTER':`CHAPTER 0${game.level+1} / 03`;
    $('level-name').textContent=game.bossArena?'Above the world':game.config.name;
    $('objective').textContent=game.bossArena?'Defeat the giant mouse.':game.level===2?'Enter the volcano.':'Find the escape pole.';
    $('objective-detail').textContent=game.bossArena?'Watch the wind-up. Strike during its pause.':game.config.subtitle;
    $('boss-hud').hidden=!game.bossArena;$('life-display').hidden=!game.bossArena;
    document.body.classList.toggle('boss-scene',game.bossArena);
    previousRevision=game.revision;
  }
  $('energy-fill').style.width=`${game.player.energy/3*100}%`;
  $('energy-value').textContent=`${game.player.energy.toFixed(game.player.energy%1>.05?1:0)} / 3`;
  $('energy-hint').textContent=game.player.energy<1?'Hunt mice. Bite and spit are still free.':game.player.energy<2?'Eat another mouse for a jumping pound.':'One mouse = one segment';
  $('checkpoint-status').classList.toggle('checkpoint-active',game.checkpointReached);
  $('checkpoint-status').innerHTML=`<span class="status-dot"></span> ${game.checkpointReached?'Checkpoint secured':'Checkpoint ahead'}`;
  $('life-display').textContent=`${20-game.player.hits} / 20 boss hits remaining`;
  $('route-progress').hidden=game.bossArena;
  if(!game.bossArena){const route=game.config.spawn.z-game.config.goal.z;const progress=Math.max(0,Math.min(100,Math.floor((game.config.spawn.z-game.player.z)/route*100)));$('route-progress').textContent=`Escape route · ${progress}%`;}
  if(game.bossArena){const boss=game.enemies[0];$('boss-fill').style.width=`${boss.hp/boss.maxHp*100}%`;$('boss-health-text').textContent=`Giant Mouse · ${Math.ceil(boss.hp/boss.maxHp*100)}%`;}
  for(const button of document.querySelectorAll('[data-attack]')){
    const active=button.dataset.attack===game.attack;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));button.classList.toggle('insufficient',button.dataset.attack==='pound'&&game.player.energy<2);
  }
  document.querySelector('.squeeze').classList.toggle('coiling',game.space);
  const target=game.target;
  $('target-label').hidden=!target||game.mode!=='playing';
  if(target){
    if(target.kind==='mouse')$('target-label').textContent='HUNTING MOUSE · Click ground to cancel';
    else if(game.squeeze)$('target-label').textContent=`SQUEEZING · Keep holding Space · ${Math.min(100,Math.round(game.squeeze.elapsed/2*100))}%`;
    else if(game.jump)$('target-label').textContent='JUMPING POUND · Leaping to target';
    else if(game.space)$('target-label').textContent=target.knock>0?'TARGET DOWN · Wait for it to stand':game.player.energy<1?'NEED ENERGY · Eat a mouse to squeeze':'COILED · Waiting for target to approach';
    else if(game.approachingPound)$('target-label').textContent='APPROACHING JUMP RANGE · Click ground to reposition';
    else $('target-label').textContent=game.path.length?'TARGET KEPT · Attacks postponed while moving':game.attack==='pound'&&game.player.energy<2?'NEED 2 ENERGY · Bite or spit are still available':`${game.attack==='bite'?'VENOM BITE':game.attack==='spit'?'SPIT VENOM':'JUMPING POUND'} READY · Waiting for target`;
  }
}

try{
  scene=new Scene($('world'),game);$('loading').hidden=true;
  on($('start-button'),'click',()=>play(()=>game.start()));
  on($('retry-button'),'click',()=>play(()=>game.retry()));
  on($('resume-button'),'click',()=>play(()=>game.resume()));
  on($('pause-button'),'click',()=>{if(game.mode==='playing'){game.pause();syncAudio();}else if(game.mode==='paused')play(()=>game.resume());});
  on($('help-button'),'click',()=>{$('help-text').hidden=!$('help-text').hidden;});
  on($('camera-button'),'click',()=>{scene.follow=!scene.follow;$('camera-label').textContent=scene.follow?'Snake view':'Overhead';$('world').focus();});
  on($('sound-button'),'click',async()=>{try{const enabled=await audio.toggle();$('sound-button').textContent=enabled?'Effects on':'Effects off';$('sound-button').setAttribute('aria-pressed',String(enabled));}catch{announce('Audio is unavailable in this browser.');}});
  on($('music-button'),'click',async()=>{try{const enabled=await audio.toggleMusic();$('music-button').textContent=enabled?'Music on':'Music off';$('music-button').setAttribute('aria-pressed',String(enabled));}catch{$('music-button').textContent='Music off';$('music-button').setAttribute('aria-pressed','false');announce('Music is unavailable in this browser.');}});
  for(const button of document.querySelectorAll('[data-attack]'))on(button,'click',()=>{game.setAttack(button.dataset.attack);$('world').focus();});
  const canvas=scene.renderer.domElement;
  on(canvas,'click',event=>{
    if(event.button!==0||game.mode!=='playing')return;
    clearTimeout(clickTimer);
    if(event.detail>1)return;
    const point=scene.groundPoint(event);
    clickTimer=setTimeout(()=>{if(point)game.move(point);},260);
    $('world').focus();
  });
  on(canvas,'dblclick',event=>{
    event.preventDefault();clearTimeout(clickTimer);
    const target=scene.pick(event);
    if(target)game.select(target);
    else announce('Double-click a mouse, a person, or the escape pole.',1700);
  });
  on(canvas,'contextmenu',event=>event.preventDefault());
  on(canvas,'pointermove',event=>{canvas.style.cursor=scene.pick(event)?'crosshair':'default';});
  on(window,'keydown',event=>{
    if(event.code==='Escape'){event.preventDefault();if(game.mode==='playing'){game.pause();syncAudio();}else if(game.mode==='paused')play(()=>game.resume());return;}
    if(game.mode!=='playing')return;
    if(event.code==='Space'){event.preventDefault();if(!event.repeat)game.setSpace(true);}
    if(['Digit1','Digit2','Digit3'].includes(event.code))game.setAttack({Digit1:'bite',Digit2:'spit',Digit3:'pound'}[event.code]);
  });
  on(window,'keyup',event=>{if(event.code==='Space'){event.preventDefault();game.setSpace(false);}});
  on(window,'blur',()=>{clearTimeout(clickTimer);game.pause();syncAudio();});
  on(document,'visibilitychange',()=>{if(document.hidden){clearTimeout(clickTimer);game.pause();syncAudio();}});
  function tick(now){
    const dt=Math.min((now-previous)/1000,.05);previous=now;
    if(game.mode==='playing')game.setVisibility(scene.visibleIds());
    game.update(dt);handleEvents();scene.update(dt);updateUI();frameId=requestAnimationFrame(tick);
  }
  frameId=requestAnimationFrame(tick);
  // Development-only hooks let browser checks exercise the real simulation and camera.
  if(import.meta.env.DEV&&new URLSearchParams(location.search).has('test'))window.__cobra={game,scene,audio};
}catch(error){
  console.error(error);$('loading').hidden=true;$('error-message').hidden=false;
  $('error-detail').textContent=`${error.message}. This game needs a browser with WebGL enabled. Try a current version of Chrome, Edge, Firefox, or Safari.`;
}

if(import.meta.hot)import.meta.hot.dispose(()=>{
  abort.abort();cancelAnimationFrame(frameId);clearTimeout(clickTimer);clearTimeout(announcementTimer);clearTimeout(flashTimer);scene?.destroy();audio.destroy();
});
