// Original, locally synthesized score: soft minor-key exploration, urgent boss drums.
const THEMES = {
  backyard: { bpm: 80, chords: [[50,53,57],[46,50,53],[53,57,60],[48,52,55]], melody: 'triangle', drums: 0 },
  house: { bpm: 72, chords: [[49,52,56],[45,49,52],[52,56,59],[47,51,54]], melody: 'sine', drums: 0 },
  volcano: { bpm: 104, chords: [[52,55,59],[48,52,55],[50,54,57],[47,51,54]], melody: 'triangle', drums: 1 },
  boss: { bpm: 132, chords: [[50,53,57],[46,50,53],[48,52,55],[45,49,52]], melody: 'triangle', drums: 2 },
};
const MELODY = [0,2,1,3,2,1,4,2,0,1,2,4,3,2,1,2];
const frequency = midi => 440 * 2 ** ((midi - 69) / 12);

export class Audio {
  constructor() {
    this.enabled = false;
    this.musicEnabled = true;
    this.playing = false;
    this.theme = 'backyard';
    this.context = null;
    this.musicTimer = null;
    this.voices = new Set();
    this.destroyed = false;
  }

  ensureContext() {
    if (this.context) return;
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) throw new Error('Web Audio is unavailable');
    this.context = new Context();
    const c = this.context;
    this.master = c.createGain();
    this.master.gain.value = .45;
    this.master.connect(c.destination);
    this.effectsGain = c.createGain();
    this.effectsGain.gain.value = this.enabled ? 1 : 0;
    this.effectsGain.connect(this.master);
    this.musicGain = c.createGain();
    this.musicGain.gain.value = .65;
    this.musicGain.connect(this.master);

    const length = c.sampleRate * 3;
    this.noise = c.createBuffer(1, length, c.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    this.wind = c.createBufferSource();
    this.wind.buffer = this.noise;
    this.wind.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 220;
    const volume = c.createGain();
    volume.gain.value = .14;
    this.wind.connect(filter);
    filter.connect(volume);
    volume.connect(this.effectsGain);
    this.wind.start();
    c.onstatechange = () => this.syncMusic();
  }

  // Called directly from Play/Resume or a toggle to satisfy browser autoplay rules.
  async activate() {
    if (this.destroyed || (!this.musicEnabled && !this.enabled)) return;
    this.ensureContext();
    await this.context.resume();
    this.syncMusic();
  }

  async toggle() {
    this.enabled = !this.enabled;
    try {
      await this.activate();
    } catch (error) {
      this.enabled = false;
      throw error;
    }
    if (this.effectsGain) this.effectsGain.gain.setTargetAtTime(this.enabled ? 1 : 0, this.context.currentTime, .04);
    return this.enabled;
  }

  async toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    this.syncMusic();
    try {
      if (this.musicEnabled) await this.activate();
    } catch (error) {
      this.musicEnabled = false;
      this.stopMusic();
      throw error;
    }
    return this.musicEnabled;
  }

  setScene(mode, level, boss) {
    const theme = boss ? 'boss' : ['backyard','house','volcano'][level];
    const playing = mode === 'playing';
    if (this.theme === theme && this.playing === playing) return;
    this.stopMusic();
    this.theme = theme;
    this.playing = playing;
    this.syncMusic();
  }

  syncMusic() {
    if (this.destroyed || !this.musicEnabled || !this.playing || this.context?.state !== 'running') {
      this.stopMusic();
      return;
    }
    if (this.musicTimer !== null) return;
    this.musicStep = 0;
    this.nextNoteTime = this.context.currentTime + .06;
    this.scheduleMusic();
    // Schedule against the audio clock, rather than rendering frames, to avoid stutter.
    this.musicTimer = setInterval(() => this.scheduleMusic(), 80);
  }

  scheduleMusic() {
    if (this.context.state !== 'running') return;
    const theme = THEMES[this.theme], beat = 60 / theme.bpm;
    if (this.nextNoteTime < this.context.currentTime - .5) this.nextNoteTime = this.context.currentTime + .05;
    while (this.nextNoteTime < this.context.currentTime + .25) {
      const step = this.musicStep % 64;
      const chord = theme.chords[Math.floor(step / 16)];
      const when = this.nextNoteTime;
      if (step % 8 === 0) {
        for (const midi of chord) this.note(frequency(midi + 12), when, beat * 3.8, 'sine', .055, .45, .8);
      }
      if (step % (theme.drums === 2 ? 2 : 4) === 0) {
        this.note(frequency(chord[0] - 12), when, beat * 1.35, 'triangle', .12, .025, .25);
      }
      if (step % 2 === 0 && step % 16 !== 14) {
        const notes = [chord[0]+12,chord[1]+12,chord[2]+12,chord[0]+24,chord[2]+24];
        this.note(frequency(notes[MELODY[(step / 2) % MELODY.length]]), when, beat * .7, theme.melody, .065, .015, .3);
      }
      if (step % (theme.drums === 2 ? 2 : 8) === 0 && this.theme !== 'house') {
        this.note(95, when, .19, 'sine', theme.drums ? .2 : .08, .005, .17, -58);
      }
      if (theme.drums && step % 2 === 1) this.percussion(when, .055, .045, 4500);
      if (theme.drums === 2 && step % 8 === 4) this.percussion(when, .15, .09, 1400);
      this.musicStep++;
      this.nextNoteTime += beat / 2;
    }
  }

  trackVoice(source, gain, filter, bus, when, duration, volume, attack, release) {
    gain.gain.setValueAtTime(.0001, when);
    gain.gain.linearRampToValueAtTime(volume, when + Math.min(attack, duration / 3));
    gain.gain.setValueAtTime(volume, when + Math.max(attack, duration - release));
    gain.gain.exponentialRampToValueAtTime(.0001, when + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(bus === 'music' ? this.musicGain : this.effectsGain);
    const voice = { source, gain, filter, bus };
    this.voices.add(voice);
    source.onended = () => {
      source.disconnect(); filter.disconnect(); gain.disconnect();
      this.voices.delete(voice);
    };
    source.start(when);
    source.stop(when + duration + .02);
  }

  note(hz, when, duration, type, volume, attack, release, slide = 0, bus = 'music') {
    const c = this.context, osc = c.createOscillator(), filter = c.createBiquadFilter(), gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, when);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, hz + slide), when + duration);
    filter.type = 'lowpass';
    filter.frequency.value = bus === 'music' ? 1800 : 5000;
    this.trackVoice(osc, gain, filter, bus, when, duration, volume, attack, release);
  }

  percussion(when, duration, volume, cutoff) {
    const c = this.context, source = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain();
    source.buffer = this.noise;
    filter.type = 'highpass';
    filter.frequency.value = cutoff;
    this.trackVoice(source, gain, filter, 'music', when, duration, volume, .003, duration * .85);
  }

  stopMusic() {
    clearInterval(this.musicTimer);
    this.musicTimer = null;
    if (!this.context) return;
    const now = this.context.currentTime;
    for (const voice of this.voices) {
      if (voice.bus !== 'music') continue;
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(Math.max(.0001, voice.gain.gain.value), now);
      voice.gain.gain.linearRampToValueAtTime(.0001, now + .04);
      voice.source.stop(now + .05);
    }
  }

  tone(hz, duration = .15, type = 'sine', volume = .15, slide = 0, delay = 0) {
    if (!this.enabled || this.context?.state !== 'running' || this.destroyed) return;
    this.note(hz, this.context.currentTime + delay, duration, type, volume, .01, duration * .7, slide, 'effects');
  }

  event(e) {
    if (e.type === 'eat') { this.tone(400,.13,'sine',.1,250); this.tone(650,.12,'sine',.08,200,.08); }
    if (e.type === 'bite') this.tone(130,.12,'sawtooth',.04,-90);
    if (e.type === 'spit') this.tone(800,.18,'triangle',.035,-600);
    if (e.type === 'pound' || e.type === 'swing') this.tone(90,.35,'triangle',.24,-65);
    if (e.type === 'jump') this.tone(140,.5,'sine',.08,400);
    if (e.type === 'hit' || e.type === 'lose') this.tone(100,.4,'sawtooth',.08,-65);
    if (e.type === 'checkpoint' || e.type === 'level-clear') for (let i=0; i<3; i++) this.tone(330+i*110,.4,'sine',.1,0,i*.13);
    if (e.type === 'warning') this.tone(e.boss?85:160,.35,'triangle',.08,-20);
    if (e.type === 'eruption') this.tone(45,2,'sawtooth',.06,90);
    if (e.type === 'win') for (let i=0; i<5; i++) this.tone([330,440,550,660,880][i],.7,'sine',.1,0,i*.18);
  }

  async destroy() {
    this.destroyed = true;
    this.enabled = false;
    this.stopMusic();
    if (!this.context || this.context.state === 'closed') return;
    this.context.onstatechange = null;
    this.wind.stop();
    for (const voice of this.voices) voice.source.stop();
    this.voices.clear();
    await this.context.close();
  }
}
