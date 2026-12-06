// hud.js — DOM HUD + panels. Consumes mechanic state/events only.
(function () {
  'use strict';

  function fmtTime(t) {
    var m = Math.floor(t / 60);
    var s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }

  function createHud(callbacks) {
    var el = {};
    ['hud', 'hud-pos', 'hud-lap', 'hud-time', 'hud-speed', 'nitro-fill', 'hud-mute',
     'popup', 'countdown', 'panel-menu', 'panel-pause', 'panel-results',
     'results-title', 'results-list', 'confetti', 'touch'].forEach(function (id) {
      el[id] = document.getElementById(id);
    });
    var popupTimer = null;
    var takedownPopupUntil = 0;

    function popup(text, ms) {
      if (text.indexOf('OVERTAKE') === 0 && Date.now() < takedownPopupUntil) return;
      if (text.indexOf('TAKEDOWN') === 0 || text.indexOf('TAKEN DOWN') === 0) {
        takedownPopupUntil = Date.now() + 2600;
      }
      el.popup.textContent = text;
      el.popup.classList.add('show');
      if (popupTimer) clearTimeout(popupTimer);
      popupTimer = setTimeout(function () { el.popup.classList.remove('show'); }, ms || 1500);
    }

    function confetti() {
      var colors = ['#ff7a1a', '#ffd76a', '#37b24d', '#2e7fe8', '#e83a2e', '#9b4de8'];
      for (var i = 0; i < 90; i++) {
        var d = document.createElement('div');
        d.className = 'confetti-bit';
        d.style.left = Math.random() * 100 + 'vw';
        d.style.background = colors[i % colors.length];
        d.style.animationDuration = (2.2 + Math.random() * 2) + 's';
        d.style.animationDelay = (Math.random() * 0.8) + 's';
        el.confetti.appendChild(d);
      }
      setTimeout(function () { el.confetti.innerHTML = ''; }, 6000);
    }

    function showResults(results, playerPos) {
      el['results-title'].textContent = playerPos === 1 ? 'YOU WIN!' : 'FINISHED P' + playerPos;
      el['results-list'].innerHTML = results.map(function (r, i) {
        var t = r.time !== null ? ' — ' + fmtTime(r.time) : '';
        return '<li' + (r.isPlayer ? ' class="you"' : '') + '>' + (i + 1) + '. ' + r.name + t + '</li>';
      }).join('');
      el['panel-results'].classList.remove('hidden');
      if (playerPos === 1) confetti();
    }

    function onEvent(ev, race) {
      switch (ev.type) {
        case 'countdown':
          el.countdown.textContent = ev.value > 0 ? String(ev.value) : 'GO!';
          el.countdown.classList.remove('hidden');
          break;
        case 'go':
          el.countdown.textContent = 'GO!';
          setTimeout(function () { el.countdown.classList.add('hidden'); }, 650);
          break;
        case 'overtake': popup('OVERTAKE! P' + ev.position); break;
        case 'lead': popup('TAKES THE LEAD!', 1900); break;
        case 'takedown':
          if (ev.attackerId === 0) popup('TAKEDOWN!', 2600);
          else if (ev.victimId === 0) popup('TAKEN DOWN!', 2600);
          break;
        case 'bigair': popup('BIG AIR!', 1500); break;
        case 'lap':
          popup(ev.lap >= 3 ? 'FINAL LAP!' : 'LAP ' + ev.lap, 1500);
          break;
        case 'pause': el['panel-pause'].classList.remove('hidden'); break;
        case 'resume': el['panel-pause'].classList.add('hidden'); break;
        case 'racefinish':
          el.popup.classList.remove('show');
          showResults(ev.results, race.player.position);
          break;
      }
    }

    function update(race) {
      if (race.phase === 'racing' && race.time > 1.2) el.countdown.classList.add('hidden');
      var p = race.player;
      el['hud-pos'].textContent = p.position + '/6';
      el['hud-lap'].textContent = 'LAP ' + Math.min(3, Math.max(1, p.lapCount)) + '/3';
      el['hud-time'].textContent = fmtTime(race.time);
      el['hud-speed'].innerHTML = Math.round(Math.abs(p.vF) * 3.6) + ' <span>KM/H</span>';
      el['nitro-fill'].style.width = p.nitro.toFixed(0) + '%';
    }

    function setPhase(phase) {
      el['panel-menu'].classList.toggle('hidden', phase !== 'menu');
      el.hud.classList.toggle('hidden', phase === 'menu');
      if (phase !== 'finished') el['panel-results'].classList.add('hidden');
      if (phase === 'countdown' || phase === 'racing') el['panel-pause'].classList.add('hidden');
    }

    function setMuted(m) { el['hud-mute'].classList.toggle('hidden', !m); }
    function showTouch(show) { el.touch.classList.toggle('hidden', !show); }

    document.getElementById('btn-start').addEventListener('click', callbacks.onStart);
    document.getElementById('btn-restart').addEventListener('click', callbacks.onStart);
    document.getElementById('btn-restart-pause').addEventListener('click', callbacks.onStart);
    document.getElementById('btn-resume').addEventListener('click', callbacks.onResume);

    return { update: update, onEvent: onEvent, setPhase: setPhase, setMuted: setMuted, showTouch: showTouch, popup: popup };
  }

  window.MudHud = { createHud: createHud };
})();
