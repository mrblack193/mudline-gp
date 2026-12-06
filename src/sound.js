// sound.js — WebAudio synth: engine, skid, crash, beeps. No audio files.
(function () {
  'use strict';

  function createSound() {
    var ctx = null, engineOsc = null, engineGain = null, skidGain = null;
    var muted = false;

    function init() {
      if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        engineOsc = ctx.createOscillator();
        engineOsc.type = 'sawtooth';
        var lp = ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 700;
        engineGain = ctx.createGain(); engineGain.gain.value = 0;
        engineOsc.connect(lp); lp.connect(engineGain); engineGain.connect(ctx.destination);
        engineOsc.start();

        var len = ctx.sampleRate;
        var buf = ctx.createBuffer(1, len, ctx.sampleRate);
        var data = buf.getChannelData(0);
        for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        var noise = ctx.createBufferSource();
        noise.buffer = buf; noise.loop = true;
        var bp = ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.8;
        skidGain = ctx.createGain(); skidGain.gain.value = 0;
        noise.connect(bp); bp.connect(skidGain); skidGain.connect(ctx.destination);
        noise.start();
      } catch (e) { ctx = null; }
    }

    function beep(freq, dur, type, vol) {
      if (!ctx || muted) return;
      try {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type || 'square'; o.frequency.value = freq;
        g.gain.setValueAtTime(vol || 0.12, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
        o.connect(g); g.connect(ctx.destination);
        o.start(); o.stop(ctx.currentTime + dur);
      } catch (e) {}
    }

    function crash(strength) {
      if (!ctx || muted) return;
      try {
        var len = Math.floor(ctx.sampleRate * 0.25);
        var buf = ctx.createBuffer(1, len, ctx.sampleRate);
        var data = buf.getChannelData(0);
        for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        var src = ctx.createBufferSource(); src.buffer = buf;
        var g = ctx.createGain(); g.gain.value = Math.min(0.4, 0.12 + (strength || 4) * 0.03);
        src.connect(g); g.connect(ctx.destination);
        src.start();
      } catch (e) {}
    }

    function onEvent(ev) {
      if (ev.type === 'countdown') beep(ev.value > 0 ? 440 : 880, ev.value > 0 ? 0.15 : 0.4, 'square', 0.14);
      else if (ev.type === 'go') beep(880, 0.4, 'square', 0.14);
      else if (ev.type === 'takedown') { crash(9); beep(160, 0.3, 'sawtooth', 0.16); }
      else if (ev.type === 'bump') crash(ev.strength);
      else if (ev.type === 'bigair') beep(660, 0.18, 'sine', 0.12);
      else if (ev.type === 'overtake' || ev.type === 'lead') beep(740, 0.12, 'sine', 0.1);
      else if (ev.type === 'land' && ev.airTime > 0.4) crash(4);
      else if (ev.type === 'racefinish') { beep(523, 0.15, 'square', 0.12); setTimeout(function () { beep(784, 0.3, 'square', 0.12); }, 160); }
    }

    function update(race) {
      if (!ctx) return;
      var p = race.player;
      var racing = race.phase === 'racing' && !race.paused;
      var target = muted || !racing ? 0 : 0.05 + Math.min(0.05, Math.abs(p.vF) * 0.0015);
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(55 + Math.abs(p.vF) * 4.2 + (p.nitroActive ? 45 : 0), ctx.currentTime, 0.06);
      skidGain.gain.setTargetAtTime(!muted && racing && (p.drifting || p.spinTimer > 0) ? 0.14 : 0, ctx.currentTime, 0.05);
    }

    function toggleMute() {
      muted = !muted;
      if (ctx && muted) { engineGain.gain.value = 0; skidGain.gain.value = 0; }
      return muted;
    }

    return { init: init, onEvent: onEvent, update: update, toggleMute: toggleMute };
  }

  window.MudSound = { createSound: createSound };
})();
