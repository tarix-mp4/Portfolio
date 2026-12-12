/* V9 / The Director’s Playground. Chapter navigation shares V8’s scroll job. */
(() => {
  'use strict';
  const $ = (s, scope = document) => scope.querySelector(s);
  const $$ = (s, scope = document) => [...scope.querySelectorAll(s)];
  const root = document.documentElement;
  const motion = window.tarixV6Motion;
  if (!motion) return;
  const emit = (name, detail) => document.dispatchEvent(new CustomEvent('portfolio:' + name, { detail }));
  const on = (name, listener) => document.addEventListener('portfolio:' + name, event => listener(event.detail));
  const defaultScene = { id: 'top', index: 0, progress: 0 };
  let chapter = defaultScene;
  const preferences = {
    get(key, fallback) { try { return localStorage.getItem('tarix-v9-' + key) ?? fallback; } catch (_) { return fallback; } },
    set(key, value) { try { localStorage.setItem('tarix-v9-' + key, value); } catch (_) {} },
  };
  const pad = number => String(number).padStart(2, '0');
  const setText = (element, value) => { if (element.textContent !== value) element.textContent = value; };
  const director = $('#director-toggle'), hud = $('#director-hud'), rail = $('#v9-filmstrip');
  const details = $('#v9-chapters'), stripLinks = $$('.v9-film-links a', rail);
  let directorOn = false, take = 1;
  const play = (name, options) => window.tarixSound?.play(name, options);
  function paintChapter(change = false) {
    const n = pad(chapter.index + 1), label = $('span', stripLinks[chapter.index]).textContent;
    setText($('#v9-rail-number'), n + ' / ' + pad(stripLinks.length));
    setText($('#v9-rail-title'), label);
    setText($('#v9-scene-readout'), 'SCENE ' + n);
    setText($('#v9-take-readout'), 'TAKE ' + pad(chapter.id === 'contact' ? take : 1));
    setText($('#v9-chapter-title'), label.toUpperCase());
    stripLinks.forEach((a, i) => {
      if (i === chapter.index) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    });
    if (change && directorOn && motion.canMove()) focusPulse();
  }
  let pulse;
  function focusPulse() {
    pulse?.cancel();
    if (!motion.canMove()) return;
    pulse = $('.v9-af', hud).animate([
      { opacity: 0, transform: 'translate(-50%,-50%) scale(1.15)' },
      { opacity: .62, transform: 'translate(-50%,-50%) scale(1)', offset: .42 },
      { opacity: 0, transform: 'translate(-50%,-50%) scale(.98)' },
    ], { duration: 680, easing: 'cubic-bezier(.2,.7,.22,1)' });
  }
  function setDirector(value, audible = false) {
    directorOn = Boolean(value);
    root.classList.toggle('v9-director-on', directorOn);
    director.setAttribute('aria-pressed', String(directorOn));
    hud.hidden = !directorOn;
    preferences.set('director', directorOn ? '1' : '0');
    if (!directorOn) pulse?.cancel(); else paintChapter(true);
    if (audible) play('monitor');
    emit('director', { enabled: directorOn });
  }
  director.addEventListener('click', () => setDirector(!directorOn, true));
  rail.hidden = director.hidden = false;
  const wideRail = matchMedia('(min-width: 1180px)');
  const syncRail = () => { details.open = wideRail.matches; };
  wideRail.addEventListener('change', syncRail); syncRail();
  stripLinks.forEach(link => link.addEventListener('click', () => {
    if (!wideRail.matches) details.open = false;
  }));
  document.addEventListener('pointerdown', event => {
    if (!wideRail.matches && details.open && !rail.contains(event.target)) details.open = false;
  }, { passive: true });
  rail.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !wideRail.matches && details.open) { details.open = false; $('summary', details).focus(); }
  });
  let progressKey = '';
  on('chapter-position', next => {
    const changed = chapter.id !== next.id;
    chapter = next;
    if (changed) { paintChapter(true); emit('chapter', next); }
    const p = ((next.index + next.progress) / stripLinks.length).toFixed(3);
    if (p !== progressKey) { rail.style.setProperty('--v9-travel', p); progressKey = p; }
  });
  on('cut', cut => { take = cut.take; if (chapter.id === 'contact') paintChapter(); });
  motion.onChange(() => { if (!motion.canMove()) pulse?.cancel(); });
  setDirector(preferences.get('director', '0') === '1');
  Object.defineProperty(window, 'tarixPlayground', { value: Object.freeze({
    $, $$, root, motion, emit, on, pad, setText, preferences, play,
    director: () => directorOn, setDirector, chapter: () => chapter
  }) });
})();
