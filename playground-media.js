/* V9 screening tools. One existing player; no MP4 loads for thumbnail previews. */
(() => {
  'use strict';
  const { $, $$, motion, on, emit, play, setText, pad } = window.tarixPlayground;
  const screening = window.tarixScreening;
  const dialog = $('#project-dialog'), controls = $('#v9-monitor-controls');
  const timeline = $('#v9-timeline'), button = $('#v9-timeline-toggle'), rail = $('#v9-track');
  const slider = $('#v9-seek'), frame = $('#v9-frame'), samples = $('#v9-timeline-frames');
  const current = $('#v9-current-time'), durationLabel = $('#v9-duration');
  const status = $('#v9-player-status'), address = $('#v9-share-address');
  const metas = JSON.parse($('#scrub-preview-data').textContent);
  const lighting = {
    showreel: '#d29b62', playthings: '#d58d69', 'a-quiet-trail': '#ca6079', elham: '#c4a483',
    'vision-types': '#8ab7ce', acuity: '#91bcae', vfx: '#ae8bfa', 'social-campaigns': '#c67db1', 'deer-scene': '#c58b50'
  };
  let key, video, meta, ready = false, opened = false, scrub = false, hover = false, owner;
  let revision = 0, decodedFrame = -1, width = 0, left = 0, x = 0, job = 0, videoFailed = false, entrance;
  const clock = time => {
    if (!Number.isFinite(time)) return '—';
    const tenths = Math.floor(Math.max(0, time) * 10);
    return pad(Math.floor(tenths / 600)) + ':' + pad(Math.floor(tenths / 10) % 60) + '.' + tenths % 10;
  };
  const total = () => video && Number.isFinite(video.duration) ? video.duration : (meta?.duration || 0);
  const seekable = () => video && !videoFailed && !video.error && video.readyState > 0 && total() > 0;
  const say = text => { status.hidden = !text; setText(status, text); };
  function drawTile(tile, n) {
    const col = n % meta.columns, row = Math.floor(n / meta.columns);
    tile.style.backgroundSize = meta.columns * 100 + '% ' + meta.rows * 100 + '%';
    tile.style.backgroundPosition = (col * 100 / Math.max(1, meta.columns - 1)) + '% ' +
      (row * 100 / Math.max(1, meta.rows - 1)) + '%';
    tile.style.backgroundImage = 'url("' + meta.sheet + '")';
    tile.dataset.frame = n;
  }
  function preview(time) {
    if (!ready || !meta) return;
    // Choose the nearest sampled time; do not assume a constant interval.
    let lo = 0, hi = meta.times.length - 1;
    while (lo < hi) {
      const m = (lo + hi) >>> 1;
      if (meta.times[m] < time) lo = m + 1; else hi = m;
    }
    const n = lo > 0 && time - meta.times[lo - 1] < meta.times[lo] - time ? lo - 1 : lo;
    if (n === decodedFrame) return;
    decodedFrame = n; drawTile(frame, n);
    setText($('#v9-sample-time'), 'SOURCE FRAME / ' + clock(meta.times[n]));
  }
  async function loadFrames() {
    if (ready || !meta || !opened) return;
    const stamp = ++revision;
    try {
      const image = new Image();
      image.src = meta.sheet;
      await image.decode();
      if (stamp !== revision || !dialog.open || !opened) return;
      if (image.naturalWidth !== meta.frameWidth * meta.columns || image.naturalHeight !== meta.frameHeight * meta.rows) throw new Error('Invalid sheet');
      ready = true; samples.replaceChildren();
      const tileCount = 7;
      samples.style.setProperty('--frame-aspect', meta.frameWidth + ' / ' + meta.frameHeight);
      frame.style.aspectRatio = meta.frameWidth + ' / ' + meta.frameHeight;
      for (let i = 0; i < tileCount; i++) {
        const tile = document.createElement('i');
        drawTile(tile, Math.round(i * (meta.frameCount - 1) / (tileCount - 1)));
        samples.append(tile);
      }
      samples.hidden = false; frame.hidden = false; decodedFrame = -1; paint();
    } catch (_) {
      if (stamp === revision) setText($('#v9-sample-time'), 'ORIGINAL PREVIEW SHEET COULD NOT LOAD');
    }
  }
  function updateReadouts(value) {
    const t = total();
    const position = t ? Math.max(0, Math.min(1, value / t)) : 0;
    rail.style.setProperty('--v9-playhead', (position * 100).toFixed(3) + '%');
    setText(current, t ? clock(value) : '—'); setText(durationLabel, t ? clock(t) : '—');
    slider.setAttribute('aria-valuetext', t ? clock(value) + ' of ' + clock(t) : 'No timeline');
    preview(value);
  }
  function paint() {
    if (!opened || timeline.hidden) return;
    const playable = seekable();
    const t = total();
    slider.max = String(t || 1);
    slider.disabled = !playable && !meta;
    const label = !meta && !video ? 'EXTERNAL SCREENING' : playable ? 'EDITOR / SOURCE' : 'EDITOR / PREVIEW ONLY';
    setText($('#v9-timeline-label'), label);
    if (!ready) setText($('#v9-sample-time'), meta ? 'LOADING ORIGINAL FRAME SAMPLES' : 'NO ORIGINAL FRAME SHEET');
    setText($('#v9-timeline-note'),
      playable ? 'Original frame samples. Drag or use the arrow keys to seek.' :
      video && !videoFailed ? 'Preview the source frames while the native player loads.' :
      meta ? 'Scrub original frame samples. Full seeking requires the original MP4.' :
      'This film plays through YouTube. Use its player controls.');
    if (playable && !scrub && !hover) slider.value = String(video.currentTime || 0);
    if (!scrub && !hover) updateReadouts(Number(slider.value));
  }
  function toggleTimeline(force) {
    opened = force ?? !opened;
    button.setAttribute('aria-expanded', String(opened));
    timeline.hidden = !opened;
    entrance?.cancel();
    if (opened) {
      if (video && video.preload === 'none') video.preload = 'metadata';
      paint(); loadFrames();
      if (motion.motionAllowed()) entrance = timeline.animate([
        { opacity: 0, transform: 'translateY(-5px)' },
        { opacity: 1, transform: 'none' },
      ], { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' });
    } else { revision++; resetPointer(); }
  }
  function resetPointer() {
    if (job) motion.cancelFrame(job);
    job = 0; hover = scrub = false; width = 0;
  }
  button.addEventListener('click', () => toggleTimeline());
  slider.addEventListener('input', () => { hover = false; updateReadouts(Number(slider.value)); });
  slider.addEventListener('change', () => {
    scrub = hover = false;
    if (seekable()) {
      try { video.currentTime = Math.min(Number(slider.value), Math.max(0, video.duration - .02)); }
      catch (_) { say('The video cannot seek yet. Try again after it starts.'); }
    }
    updateReadouts(Number(slider.value));
  });
  slider.addEventListener('pointerdown', () => { scrub = true; });
  slider.addEventListener('pointerup', () => { scrub = false; });
  slider.addEventListener('pointercancel', () => { resetPointer(); paint(); });
  slider.addEventListener('blur', () => { resetPointer(); paint(); });
  rail.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || scrub || !meta || !ready) return;
    x = event.clientX; hover = true;
    if (!job) job = motion.scheduleFrame(() => {
      job = 0;
      if (!width) { const box = rail.getBoundingClientRect(); width = box.width; left = box.left; }
      if (width && hover) updateReadouts(Math.max(0, Math.min(1, (x - left) / width)) * total());
    });
  }, { passive: true });
  rail.addEventListener('pointerleave', () => { if (!scrub) { resetPointer(); paint(); } });
  addEventListener('resize', () => { width = 0; }, { passive: true });
  dialog.addEventListener('scroll', () => { width = 0; }, { passive: true });
  $('#v9-copy-project').addEventListener('click', async () => {
    const url = screening.url(key);
    if (navigator.clipboard && window.isSecureContext) {
      try { await navigator.clipboard.writeText(url); say('Project link copied.'); return; } catch (_) {}
    }
    address.value = url; address.hidden = false; address.select(); address.focus();
    say('Copy the selected project address.');
  });

  const reelDialog = $('#v9-reel-dialog'), picks = $('#v9-reel-picks'), stack = $('#v9-reel-order');
  const queueOutput = $('#v9-reel-status'), go = $('#v9-reel-play'), activeReel = $('#v9-reel-transport');
  const finish = $('#v9-reel-finish');
  let selected = [], reel = null, reelOrigin, madePicker = false;
  const controlsFor = new Map(), prev = $('#prev-project'), next = $('#next-project');
  function paintQueue() {
    for (const [key, input] of controlsFor) {
      input.checked = selected.includes(key);
      input.disabled = selected.length === 3 && !input.checked;
    }
    stack.replaceChildren();
    selected.forEach((key, index) => {
      const row = document.createElement('li');
      const name = document.createElement('span'); name.textContent = screening.projects[key].title; row.append(name);
      for (const [delta, mark] of [[-1, 'Earlier'], [1, 'Later']]) {
        const step = document.createElement('button'); step.type = 'button'; step.className = 'v9-utility';
        step.textContent = mark; step.disabled = index + delta < 0 || index + delta >= selected.length;
        step.setAttribute('aria-label', 'Move ' + name.textContent + ' ' + mark.toLowerCase());
        step.addEventListener('click', () => {
          [selected[index], selected[index + delta]] = [selected[index + delta], selected[index]];
          paintQueue(); stack.children[index + delta].querySelector('button:not([disabled])')?.focus();
        }); row.append(step);
      }
      stack.append(row);
    });
    go.disabled = !selected.length;
    setText(queueOutput, selected.length + ' / 3 projects selected');
  }
  function openReel() {
    if ($('dialog[open]')) return;
    reelOrigin = document.activeElement;
    if (!madePicker) {
      for (const id of screening.order) {
        const project = screening.projects[id];
        if (!project.nativeSrc) continue;
        const label = document.createElement('label'), input = document.createElement('input');
        input.type = 'checkbox'; label.append(input, document.createTextNode(project.title));
        input.addEventListener('change', () => {
          if (input.checked && selected.length < 3 && !selected.includes(id)) selected.push(id);
          else if (!input.checked) selected = selected.filter(item => item !== id);
          paintQueue();
        });
        picks.append(label); controlsFor.set(id, input);
      }
      madePicker = true;
    }
    paintQueue(); reelDialog.showModal(); document.body.classList.add('dialog-open'); document.documentElement.classList.add('screening'); motion.notify();
    $('#v9-reel-close').focus({preventScroll:true});
  }
  $$('[data-v9-reel]').forEach(open => { open.hidden = false; open.addEventListener('click', openReel); });
  $('#v9-reel-close').addEventListener('click', () => reelDialog.close());
  reelDialog.addEventListener('close', () => {
    if (reelDialog.open || $('dialog[open]')) return;
    document.body.classList.remove('dialog-open'); document.documentElement.classList.remove('screening'); motion.notify();
    reelOrigin?.focus({ preventScroll:true });
  });
  function paintReel() {
    activeReel.hidden = !reel; finish.hidden = !reel?.done;
    if (reel) {
      dialog.dataset.reel = 'active';
      setText($('#v9-reel-now'), reel.done ? 'MINI-REEL / COMPLETE' :
        'MINI-REEL / ' + pad(reel.at + 1) + ' OF ' + pad(reel.keys.length));
      prev.disabled = reel.at === 0; next.disabled = reel.done;
      prev.setAttribute('aria-label','Previous clip'); next.setAttribute('aria-label','Next clip');
    } else {
      delete dialog.dataset.reel;
      prev.disabled = next.disabled = false;
      prev.setAttribute('aria-label','Previous project'); next.setAttribute('aria-label','Next project');
    }
  }
  function stepReel(direction) {
    if (!reel || reel.changing) return;
    const index = reel.at + direction;
    if (index < 0) return;
    if (index >= reel.keys.length) {
      reel.done = true; video?.pause(); paintReel(); say('Your screening is complete.');
      return;
    }
    reel.changing = true;
    reel.at = index; reel.done = false; paintReel();
    screening.open(reel.keys[index]);
    if (reel) reel.changing = false;
  }
  go.addEventListener('click', () => {
    if (!selected.length) return;
    const trigger = reelOrigin;
    reel = { keys: [...selected], at: 0, cut: $('#v9-reel-length').value === 'brief' ? 18 : null };
    reelDialog.close();
    if (!screening.open(reel.keys[0], { trigger })) { reel = null; paintReel(); }
  });
  finish.addEventListener('click', screening.close);
  on('reel-step', stepReel);
  on('project', data => {
    owner?.abort(); owner = new AbortController();
    const signal = owner.signal;
    resetPointer(); revision++; ready = false; videoFailed = false; decodedFrame = -1;
    key = data.key; video = data.video; meta = metas[key];
    address.hidden = true; say('');
    slider.value = '0'; current.textContent = clock(0);
    samples.replaceChildren(); samples.hidden = true; frame.hidden = true;
    dialog.style.setProperty('--v9-project-glow', lighting[key] || '#c8a87a');
    controls.hidden = false;
    paintReel();
    if (video) {
      video.addEventListener('loadedmetadata', paint, { signal });
      video.addEventListener('durationchange', paint, { signal });
      video.addEventListener('seeked', paint, { signal });
      video.addEventListener('timeupdate', () => {
        if (reel?.cut && !reel.done && video.currentTime >= reel.cut && !video.seeking) stepReel(1);
        else paint();
      }, { signal });
      video.addEventListener('ended', () => { if (reel && !reel.done) stepReel(1); }, { signal });
    }
    if (opened) { paint(); loadFrames(); }
    play('interface');
  });
  on('media-error', ({key: failedKey}) => {
    if (key !== failedKey) return;
    videoFailed = true; paint();
    say(reel ? 'This source could not play here. Use Next clip or open the original link.' :
      'This source could not play here. Use the source link or browse the original preview frames.');
  });
  on('project-close', () => {
    owner?.abort(); revision++; video = null; reel = null; paintReel(); toggleTimeline(false); address.hidden = true;
  });
})();
