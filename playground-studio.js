/* V9 / Manual key light and a short hold of the actual studio composition. */
(() => {
  'use strict';
  const { $, motion, emit, on, play } = window.tarixPlayground;
  const studio = $('#v9-studio-light'), pad = $('#v9-lamp-pad');
  const inputs = [$('#v9-light-x'), $('#v9-light-y'), $('#v9-light-level')];
  const capture = $('#v9-capture-frame');
  let override = false, gesture = null, pending = 0, exposure, stopCapture;
  const range = v => Math.max(0, Math.min(1, v));
  function setLight() {
    pending = 0;
    const [u, v, i] = inputs.map(input => Number(input.value));
    pad.style.setProperty('--v9-lamp-x', (u + 100) / 2 + '%');
    pad.style.setProperty('--v9-lamp-y', (v + 100) / 2 + '%');
    $('#hero-art').dataset.manualLight = String(override);
    inputs.forEach(input => {
      input.previousElementSibling.lastElementChild.value = input.value + (input === inputs[2] ? '%' : '');
    });
    emit('studio-light', { active: override, x: u / 100, y: v / 100, level: i / 100 });
  }
  function queue() { if (!pending) pending = motion.scheduleFrame(setLight); }
  function place(event) {
    const { rect } = gesture;
    inputs[0].value = Math.round(range((event.clientX - rect.left) / rect.width) * 200 - 100);
    inputs[1].value = Math.round(range((event.clientY - rect.top) / rect.height) * 200 - 100);
    override = true; queue();
  }
  for (const input of inputs) input.addEventListener('input', () => { override = true; queue(); });
  pad.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    gesture = { pointer: event.pointerId, rect: pad.getBoundingClientRect() };
    pad.setPointerCapture(event.pointerId); place(event);
  });
  pad.addEventListener('pointermove', event => {
    if (gesture?.pointer === event.pointerId) place(event);
  }, { passive: true });
  for (const name of ['pointerup','pointercancel','lostpointercapture']) pad.addEventListener(name, () => { gesture = null; });
  studio.addEventListener('toggle', () => {
    if (!studio.open) return;
    $('#v9-light-kind').textContent = window.__tarixMotion?.renderer === 'webgl' ? 'KEY LIGHT / POSITION' : 'AMBIENT LIGHT / WEBGL UNAVAILABLE';
    play('ui');
  });
  document.addEventListener('pointerdown', event => {
    if (studio.open && !studio.contains(event.target) && !event.target.closest('#motion-sculpture')) studio.open = false;
  }, { passive:true });
  studio.addEventListener('keydown', event => {
    if (event.key === 'Escape' && studio.open) { event.preventDefault(); studio.open = false; $('summary',studio).focus(); }
  });
  $('#v9-light-reset').addEventListener('click', () => {
    override = false; inputs.forEach(input => { input.value = input.defaultValue; }); queue(); play('ui');
  });
  studio.hidden = false;
  function clearCapture() {
    clearTimeout(stopCapture); exposure?.cancel(); capture.hidden = true;
  }
  on('flash', ({ manual, light }) => {
    if (!manual) return;
    clearCapture(); capture.hidden = false;
    $('b', capture).textContent = light ? 'FRAME HOLD / STUDIO' : 'FRAME MARKED / NO FLASH';
    if (motion.motionAllowed()) exposure = capture.animate([
      { opacity: 0 }, { opacity: 1, offset: .145 }, { opacity: .79, offset: .61 }, { opacity: 0 },
    ], { duration: 450, easing: 'cubic-bezier(.2,.6,.3,1)' });
    stopCapture = setTimeout(clearCapture, motion.motionAllowed() ? 450 : 600);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearCapture(); });
  window.addEventListener('pagehide', () => { clearCapture(); if (pending) motion.cancelFrame(pending); pending = 0; });
})();

/* A private set log. Only three booleans are stored on this device. */
(() => {
  'use strict';
  const { on, emit, preferences, play } = window.tarixPlayground;
  const keys = ['geralt','shutter','clapper'];
  const found = new Set(preferences.get('discoveries','').split(',').filter(key => keys.includes(key)));
  const state = () => keys.filter(key => found.has(key));
  function signal(unlocked = false) {
    preferences.set('discoveries', state().join(','));
    emit('discoveries', {found:state(), count:found.size});
    const badge = document.getElementById('v9-cut-unlock');
    if (badge) {
      badge.hidden = found.size !== keys.length;
      if (unlocked && window.tarixPlayground.motion.motionAllowed()) badge.animate([
        {opacity:0, transform:'translateY(5px)'},{opacity:1,transform:'none'}
      ], {duration:510,easing:'ease-out'});
    }
    if (unlocked) { play('monitor'); emit('director-cut-unlocked'); }
  }
  function mark(key) {
    if (found.has(key)) return;
    found.add(key); signal(found.size === keys.length);
  }
  on('flash', ({manual}) => { if (manual) mark('shutter'); });
  on('cut', () => mark('clapper'));
  on('geralt-found', () => { play('catFound', {group:'geralt'}); mark('geralt'); });
  on('discovery-reset', () => { found.clear(); signal(); });
  on('discovery-request', () => signal());
  document.addEventListener('DOMContentLoaded', () => signal(), {once:true});
})();
