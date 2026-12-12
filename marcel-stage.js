const host = document.querySelector('[data-marcel-stage]');

if (host) mountStage(host);

function mountStage(stage) {
  const find = selector => stage.querySelector(selector);
  const all = selector => [...stage.querySelectorAll(selector)];
  const surface = find('[data-marcel-view]');
  const canvas = find('[data-marcel-canvas]');
  const poster = find('[data-marcel-poster]');
  const activate = find('[data-marcel-activate]');
  const open = find('[data-marcel-open]');
  const openLabel = open.lastChild;
  const status = find('[data-marcel-status]');
  const orbit = find('[data-marcel-orbit]');
  const consoleControls = find('[data-marcel-controls]');
  const stillControls = find('[data-marcel-stills]');
  const modeControls = find('[data-marcel-modes]');
  const clips = find('[data-marcel-clips]');
  const poses = find('[data-marcel-poses]');
  const arm = find('[data-marcel-arm]');
  const reset = find('[data-marcel-reset]');
  const buttons = all('[data-clip]');
  const modes = all('[data-mode]');
  const sliders = all('[data-pose]');
  const stills = all('[data-view]');
  const zoomIn = find('[data-orbit="in"]');
  const zoomOut = find('[data-orbit="out"]');
  const compact = matchMedia('(max-width: 680px), (pointer: coarse)');
  const motion = window.tarixV6Motion;

  let viewer = null;
  let inView = typeof IntersectionObserver !== 'function';
  let mode = 'play';
  let currentClip = '';
  let gesture = null;
  let values = initialValues();

  function initialValues() {
    return { head: 0, torso: 0, R: { arm: 0, elbow: 0, wrist: 0 }, L: { arm: 0, elbow: 0, wrist: 0 } };
  }

  function announce(message) {
    if (status.textContent !== message) status.textContent = message;
  }

  function useLightModel() {
    return compact.matches || navigator.connection?.saveData === true
      || ['slow-2g', '2g'].includes(navigator.connection?.effectiveType)
      || (navigator.deviceMemory !== undefined && navigator.deviceMemory <= 4);
  }

  function viewportHint() {
    return compact.matches ? 'Drag sideways to turn Marcel. Use + and − to zoom.'
      : 'Drag to turn Marcel, or use the arrow keys. Use + and − to zoom.';
  }

  function markClip(name = '') {
    currentClip = name;
    stage.dataset.clip = name;
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.clip === name));
  }

  function changeZoomState(range) {
    zoomIn.disabled = !range.canZoomIn;
    zoomOut.disabled = !range.canZoomOut;
  }

  function playbackAllowed() {
    return !document.querySelector('#motion-toggle[aria-pressed="true"]:not(:disabled)');
  }

  function updateVisibility() {
    viewer?.setVisible(inView && !document.hidden && !document.documentElement.classList.contains('screening'));
    viewer?.setPlaybackAllowed(playbackAllowed());
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      updateVisibility();
    }, { threshold: .05 });
    observer.observe(surface);
  }
  motion?.onChange(updateVisibility);
  document.addEventListener('visibilitychange', updateVisibility);

  function fallback(message, retry) {
    const hadStageFocus = stage.contains(document.activeElement);
    viewer?.dispose();
    viewer = null;
    stage.dataset.state = 'fallback';
    markClip();
    canvas.hidden = orbit.hidden = consoleControls.hidden = true;
    poster.hidden = false;
    activate.hidden = !retry;
    open.disabled = false;
    openLabel.textContent = ' Try the 3D stage again';
    open.removeAttribute('aria-busy');
    stillControls.hidden = false;
    announce(message);
    if (!retry && hadStageFocus) stills[0].focus({ preventScroll: true });
  }

  open.hidden = false;
  open.addEventListener('click', async () => {
    if (open.disabled || viewer) return;
    const light = useLightModel();
    stage.dataset.state = 'loading';
    stage.dataset.quality = light ? 'light' : 'full';
    open.disabled = true;
    open.setAttribute('aria-busy', 'true');
    openLabel.textContent = ' Preparing the stage…';
    announce('Loading Marcel’s model and animations.');
    try {
      const module = await import('./assets/marcel/stage-viewer.js');
      viewer = await module.createViewer({
        canvas,
        surface,
        light,
        scheduleFrame: motion?.scheduleFrame || requestAnimationFrame.bind(window),
        cancelFrame: motion?.cancelFrame || cancelAnimationFrame.bind(window),
        onZoom: changeZoomState,
        onFinished: name => {
          if (currentClip !== name) return;
          markClip();
          announce('Marcel is back in his neutral pose.');
        },
        onContextLoss: () => fallback('The 3D view paused. Browse the stills or watch the rig demo.', true),
      });
      const moveFocus = document.activeElement === open;
      poster.hidden = activate.hidden = stillControls.hidden = true;
      canvas.hidden = orbit.hidden = consoleControls.hidden = false;
      open.disabled = false;
      open.removeAttribute('aria-busy');
      stage.dataset.state = 'ready';
      window.tarixSound?.play('stageOpen', {group:'marcel-stage'});
      setMode('play');
      adaptControls();
      viewer.resize();
      updateVisibility();
      if (moveFocus && inView) canvas.focus({ preventScroll: true });
    } catch (error) {
      const unavailable = error?.name === 'MarcelWebGLUnavailable';
      fallback(unavailable
        ? '3D is unavailable on this device. Explore the stills or watch the rig demo.'
        : 'Marcel’s model couldn’t load. Try again, browse the stills, or watch the rig demo.', !unavailable);
    }
  });

  for (const button of stills) button.addEventListener('click', () => {
    poster.src = new URL('./assets/marcel/marcel-' + button.dataset.view + '.webp', import.meta.url).href;
    const label = button.textContent.trim();
    poster.alt = label + ' view of Marcel, the wooden puppet from Playthings';
    for (const control of stills) control.setAttribute('aria-pressed', String(control === button));
    announce(label + ' view of Marcel.');
  });

  function adaptControls() {
    const limited = useLightModel();
    if (limited && mode === 'pose') setMode('play');
    modeControls.hidden = limited;
  }
  compact.addEventListener('change', adaptControls);

  function resetSliders() {
    const current = values[arm.value];
    for (const slider of sliders) {
      const key = slider.dataset.pose;
      slider.value = key in current ? current[key] : values[key];
    }
  }
  function setMode(next) {
    if (!viewer || (next === 'pose' && useLightModel())) return;
    mode = next;
    stage.dataset.mode = mode;
    viewer.neutral();
    values = initialValues();
    markClip();
    resetSliders();
    for (const button of modes) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    clips.hidden = mode !== 'play';
    poses.hidden = mode !== 'pose';
    announce(mode === 'play' ? viewportHint() : 'Use the sliders to pose Marcel. Drag the view to inspect the pose.');
  }
  for (const button of modes) button.addEventListener('click', () => {
    if (mode !== button.dataset.mode) setMode(button.dataset.mode);
  });
  for (const button of buttons) button.addEventListener('click', () => {
    if (!viewer || button.closest('[hidden]')) return;
    const name = button.dataset.clip;
    viewer.play(name);
    markClip(name);
    announce(playbackAllowed() ? 'Playing ' + button.textContent.trim() + '.' : 'The site’s motion control is paused. Resume motion to play this animation.');
  });
  for (const slider of sliders) slider.addEventListener('input', () => {
    if (!viewer || mode !== 'pose') return;
    const key = slider.dataset.pose;
    const dest = key in values[arm.value] ? values[arm.value] : values;
    dest[key] = Number(slider.value);
    viewer.pose(values);
  });
  arm.addEventListener('change', resetSliders);

  reset.addEventListener('click', () => {
    if (!viewer) return;
    setMode(mode);
    viewer.resetCamera();
    announce('Marcel and the camera are back to neutral.');
  });

  function cameraCommand(action) {
    if (!viewer) return false;
    if (action === 'in' || action === 'out') viewer.zoomBy(action === 'in' ? .09 : -.09);
    else {
      const amount = .17;
      const step = { left: [-amount, 0], right: [amount, 0], up: [0, amount / 2], down: [0, -amount / 2] }[action];
      if (!step) return false;
      viewer.turn(...step);
    }
    return true;
  }
  for (const button of all('[data-orbit]')) button.addEventListener('click', () => cameraCommand(button.dataset.orbit));
  canvas.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey && !['+', '='].includes(event.key)) return;
    const keys = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', '+': 'in', '=': 'in', '-': 'out' };
    if (cameraCommand(keys[event.key])) event.preventDefault();
  });
  canvas.addEventListener('wheel', event => {
    if (!viewer || document.activeElement !== canvas || event.ctrlKey || !event.deltaY) return;
    event.preventDefault();
    viewer.zoomBy(Math.sign(event.deltaY) * -.075);
  }, { passive: false });
  canvas.addEventListener('pointerdown', event => {
    if (!viewer || event.button !== 0 || !event.isPrimary) return;
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, touch: event.pointerType === 'touch', moving: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!viewer || gesture?.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!gesture.moving) {
      if (gesture.touch && Math.abs(dy) > 7 && Math.abs(dy) > Math.abs(dx)) {
        finishDrag(event);
        return;
      }
      if (Math.abs(dx) < 4 && (gesture.touch || Math.abs(dy) < 4)) return;
      gesture.moving = true;
      canvas.classList.add('is-dragging');
    }
    gesture.x = event.clientX;
    gesture.y = event.clientY;
    viewer.turn(-dx * .009, gesture.touch ? 0 : dy * .006);
  });
  function finishDrag(event) {
    if (gesture?.id !== event.pointerId) return;
    gesture = null;
    canvas.classList.remove('is-dragging');
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(event, finishDrag);
}

