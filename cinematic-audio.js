/* Portfolio sound engine. Cues play from a decoded sprite, prepared on opt-in. */
(() => {
  'use strict';
  if (window.tarixSound) return;
  const Context = window.AudioContext || window.webkitAudioContext;
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const clips = Object.freeze({"shutter":{"label":"Shutter & flash","category":"Equipment","offset":0.0,"duration":0.245},"clap":{"label":"Clapperboard contact","category":"Equipment","offset":0.257,"duration":0.255},"reel":{"label":"Film transport start","category":"Equipment","offset":0.524,"duration":0.505},"reelStop":{"label":"Film transport stop","category":"Equipment","offset":1.041,"duration":0.19},"spin":{"label":"Bearing rotation","category":"Equipment","offset":1.243,"duration":0.304},"material":{"label":"Lighting gel change","category":"Equipment","offset":1.559,"duration":0.318},"interface":{"label":"Tactile selection","category":"Interface","offset":1.889,"duration":0.107},"ui":{"label":"Quiet button press","category":"Interface","offset":2.008,"duration":0.09},"monitor":{"label":"Monitor latch","category":"Interface","offset":2.11,"duration":0.185},"focus":{"label":"Focus confirmation","category":"Interface","offset":2.307,"duration":0.172},"screenOpen":{"label":"Screening room open","category":"Screening","offset":2.491,"duration":0.392},"screenClose":{"label":"Screening room close","category":"Screening","offset":2.895,"duration":0.269},"stageOpen":{"label":"Marcel’s stage opens","category":"Characters","offset":3.176,"duration":0.476},"woodJoint":{"label":"Marcel’s joint catches","category":"Characters","offset":3.664,"duration":0.166},"marchStep":{"label":"Marcel’s wooden footfall","category":"Characters","offset":3.842,"duration":0.167},"catFound":{"label":"Geralt discovery","category":"Characters","offset":4.021,"duration":0.543},"catEscape":{"label":"Cardboard spring and dash","category":"Characters","offset":4.576,"duration":0.625},"catHeart":{"label":"Geralt’s heart eyes","category":"Characters","offset":5.213,"duration":0.407}});
  const current = document.currentScript;
  const bankURL = new URL(current?.dataset.bank || 'assets/sounds/v11-foley.wav', current?.src || document.baseURI).href;
  const maxVoices = 4;
  const priority = {
    shutter: 4, clap: 4, reel: 2, reelStop: 2, material: 2, spin: 1,
    screenOpen: 2, screenClose: 2, stageOpen: 3,
    catFound: 3, catEscape: 3, catHeart: 2, woodJoint: 1, marchStep: 1,
  };
  const cooldowns = { ui: 115, focus: 120, clap: 100, shutter: 105, marchStep: 95, woodJoint: 150, catHeart: 235 };
  const settings = { enabled: false, volume: 0.58, unlocked: false, ready: false, loading: false, voices: 0,
    played: Object.create(null), failures: [], baseLatencyMs: null };
  const observers = new Set(), voices = new Set(), latest = new Map();
  let ctx, master, limiter, bank, preparing, resumePending, hiddenTimer;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const validNumber = (n, fallback) => typeof n === 'number' && Number.isFinite(n) ? n : fallback;

  try {
    settings.enabled = localStorage.getItem('tarix-sound') === 'on';
    const saved = localStorage.getItem('tarix-sound-volume');
    if (saved !== null && Number.isFinite(+saved)) settings.volume = clamp(+saved, 0, 1);
  } catch (_) {}
  const save = (k,v) => {
    try { localStorage.setItem(k,v); } catch (_) {}
  };
  const changed = () => observers.forEach(fn => { try { fn(settings); } catch (_) {} });
  const update = () => {
    const next = ctx?.state === 'running';
    if (settings.unlocked === next) return;
    settings.unlocked = next; changed();
  };

  function create() {
    if (ctx || !Context) return;
    try {
      ctx = new Context({ latencyHint: 'interactive' });
      master = ctx.createGain();
      limiter = ctx.createDynamicsCompressor();
      master.gain.value = settings.enabled ? settings.volume : 0;
      limiter.threshold.value = -13;
      limiter.knee.value = 8;
      limiter.ratio.value = 3;
      limiter.attack.value = .003;
      limiter.release.value = .086;
      master.connect(limiter);
      limiter.connect(ctx.destination);
      ctx.addEventListener('statechange', update);
      if (Number.isFinite(ctx.baseLatency)) settings.baseLatencyMs = +(ctx.baseLatency * 1000).toFixed(2);
    } catch (error) {
      settings.failures.push(String(error?.message || error));
      try { ctx?.close().catch(() => {}); } catch (_) {}
      ctx = null;
    }
  }

  function prime() {
    if (!settings.enabled || !Context) return Promise.resolve(false);
    if (bank) return Promise.resolve(true);
    if (preparing) return preparing;
    settings.loading = true; changed();
    preparing = fetch(bankURL, { credentials: 'same-origin', cache: 'force-cache' })
      .then(response => {
        if (!response.ok) throw new Error('Could not load cue bank (' + response.status + ')');
        return response.arrayBuffer();
      })
      .then(bytes => {
        const decoder = ctx || (Offline && new Offline(1,1,48000));
        if (!decoder) throw new Error('An audio activation is needed');
        return decoder.decodeAudioData(bytes);
      })
      .then(decoded => {
        const final = Object.values(clips).at(-1);
        if (decoded.duration + .001 < final.offset + final.duration) throw new Error('Cue bank and timing manifest differ');
        bank = decoded; settings.ready = true; return true;
      })
      .catch(error => {
        settings.failures.push(String(error?.message || error));
        return false;
      })
      .finally(() => {
        settings.loading = false;
        preparing = null;
        changed();
      });
    return preparing;
  }

  function unlock(gesture = false) {
    if (!settings.enabled || !Context) return Promise.resolve(false);
    create();
    if (!ctx) return Promise.resolve(false);
    // Call resume synchronously inside the trusted activation that got us here.
    // Some iOS versions require a click rather than pointerdown; retry only then.
    if (ctx.state !== 'running' && (!resumePending || gesture)) {
      let pending;
      pending = ctx.resume().then(() => {
        update();
        return settings.unlocked;
      }).catch(() => false).finally(() => {
        if (resumePending === pending) resumePending = null;
      });
      resumePending = pending;
    }
    void prime();
    update();
    return resumePending || Promise.resolve(settings.unlocked);
  }

  function remove(v) {
    if (!voices.delete(v)) return;
    try { v.source.disconnect(); v.fader.disconnect(); v.pan?.disconnect(); } catch (_) {}
    settings.voices = [...voices].filter(v => !v.dying).length;
  }
  function retreat(v, seconds=.028) {
    if (v.dying) return;
    const now = ctx.currentTime; 
    v.dying = true;
    settings.voices = [...voices].filter(x => !x.dying).length;
    try {
      const level = v.fader.gain;
      if ('cancelAndHoldAtTime' in level) level.cancelAndHoldAtTime(now);
      else {
        const at = level.value;
        level.cancelScheduledValues(now);
        level.setValueAtTime(at, now);
      }
      level.linearRampToValueAtTime(0, now + seconds);
      v.source.stop(now + seconds + .004);
    } catch (_) { remove(v); }
  }
  function stop(group, seconds=.028) {
    if (!ctx) return;
    const fade = clamp(validNumber(seconds,.028), .006, .110);
    for (const v of voices) if (!group || v.group === group) retreat(v, fade);
  }
  // No fetch, decoding, queued play, or awaited promise on an action event.
  // Missing priming or activation skips the cue so it cannot sound later.
  function schedule(name, options={}) {
    if (!settings.enabled || !settings.volume || !bank || ctx?.state !== 'running' || document.hidden ||
        !Object.hasOwn(clips,name)) return false;
    const clip = clips[name];
    const key = options.group || name;
    const gain = clamp(validNumber(options.gain,1), 0, 1.35);
    if (!gain) return false;
    const nowMs = performance.now();
    if (nowMs - (latest.get(key) ?? -1e9) < (cooldowns[name] ?? 88)) return false;
    const active = [...voices].filter(v => !v.dying);
    const rank = priority[name] ?? 1;
    if (active.length >= maxVoices) {
      const victim = active.filter(v => v.priority < rank).sort((a,b) => a.priority-b.priority || a.started-b.started)[0];
      if (!victim) return false;
      retreat(victim,.018);
    }
    if (voices.size >= maxVoices + 2) return false;
    const now = ctx.currentTime, source = ctx.createBufferSource(), fader = ctx.createGain();
    const pan = Number.isFinite(options.pan) && ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    source.buffer = bank;
    const musical = ['catHeart','catFound','focus','stageOpen'].includes(name);
    const deviation = (Math.random() * 2 - 1) * (musical ? .008 : .024);
    const rate = clamp(validNumber(options.rate, 1 + deviation), .90, 1.12);
    source.playbackRate.setValueAtTime(rate, now);
    fader.gain.setValueAtTime(gain, now);
    source.connect(fader);
    if (pan) { pan.pan.value = clamp(options.pan,-.42,.42); fader.connect(pan); pan.connect(master); }
    else fader.connect(master);
    const voice = { source, fader, pan, group:key, started:now, priority:rank, dying:false };
    voices.add(voice); settings.voices = [...voices].filter(v => !v.dying).length;
    source.onended = () => remove(voice);
    try { source.start(now,clip.offset,clip.duration); }
    catch (error) { remove(voice); settings.failures.push(String(error?.message || error)); return false; }
    latest.set(key, nowMs);
    settings.played[name] = 1 + (settings.played[name] || 0);
    return true;
  }
  function setEnabled(value) {
    settings.enabled = Boolean(value);
    save('tarix-sound',settings.enabled?'on':'muted');
    if (settings.enabled) void unlock(true);
    else stop(undefined,.023);
    if (master) master.gain.setTargetAtTime(settings.enabled ? settings.volume : 0, ctx.currentTime, .012);
    changed();
  }
  function setVolume(value) {
    settings.volume = clamp(Number.isFinite(Number(value)) ? Number(value) : 0, 0, 1);
    save('tarix-sound-volume',String(settings.volume));
    if (master) master.gain.setTargetAtTime(settings.enabled ? settings.volume : 0,ctx.currentTime,.017);
    changed();
  }
  const triggers = '[data-sound],[data-filter],.filter-button,.sound-toggle,.js-video,.photo-open,.contact-card,.button,#camera-prop,#blender-prop,#ae-prop,#wrap-clapper,.viewer-nav button,.viewer-thumb,[data-gallery-view],#view-toggle,#motion-toggle,.menu-toggle,.text-link,#director-toggle,#v9-reel-play,#v9-full-print,#geralt-cat,#v9-quick-open,#v9-help-open,#v9-credits-toggle';
  function onUserGesture(event) {
    if (!settings.enabled || !event.isTrusted || !event.target.closest?.(triggers)) return;
    if (event.type === 'keydown' && (event.repeat || !['Enter',' '].includes(event.key))) return;
    if (event.type === 'pointerdown' && event.button !== 0) return;
    void unlock(true);
  }
  for (const event of ['pointerdown','click','keydown']) {
    document.addEventListener(event,onUserGesture,{capture:true,passive:true});
  }
  document.addEventListener('visibilitychange',() => {
    window.clearTimeout(hiddenTimer);
    if (!document.hidden || !ctx) return;
    stop(undefined,.018);
    hiddenTimer = window.setTimeout(() => {
      if (document.hidden && ctx?.state === 'running') ctx.suspend().catch(() => {});
    },65);
  });
  window.addEventListener('pagehide',() => stop(undefined,.007));
  Object.defineProperty(window,'tarixSound',{ value:Object.freeze({
    supported:Boolean(Context), state:settings, clips,
    play:async (name,options) => schedule(name,options),
    prime, setEnabled, setVolume, unlock, stop,
    onChange(listener) { observers.add(listener); return () => observers.delete(listener); },
  })});
  if (settings.enabled && Offline) void prime();
})();
