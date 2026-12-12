/* V9 practical tools and the optional closing titles. */
(() => {
  'use strict';
  const { $, $$, root, motion, on, emit, pad, setText, play, director, setDirector } = window.tarixPlayground;
  const quick = $('#v9-quick-dialog'), help = $('#v9-help-dialog');
  const screening = window.tarixScreening;
  let origin, quickReady = false;
  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function close(dialog, keepFocus = false) {
    if (dialog.open) dialog.close(keepFocus ? 'keep-focus' : '');
  }
  function open(dialog, button) {
    if ($('dialog[open]')) return;
    origin = button || document.activeElement;
    dialog.returnValue = '';
    dialog.showModal(); document.body.classList.add('dialog-open'); root.classList.add('screening'); motion.notify();
    $('[data-v9-close]',dialog).focus({preventScroll:true});
    if (motion.motionAllowed()) $('.v9-tool-shell', dialog).animate([
      { opacity: .55, transform: 'translateY(7px)' }, { opacity: 1, transform: 'none' }
    ], { duration: 275, easing: 'cubic-bezier(.22,1,.36,1)' });
  }
  [help, quick].forEach(dialog => {
    $$('[data-v9-close]', dialog).forEach(control => control.addEventListener('click', () => close(dialog, control.tagName === 'A')));
    dialog.addEventListener('close', () => {
      if (dialog.open || $('dialog[open]')) return;
      document.body.classList.remove('dialog-open'); root.classList.remove('screening'); motion.notify();
      if (dialog.returnValue !== 'keep-focus') origin?.focus({preventScroll:true});
    });
  });
  function prepareQuickView() {
    if (quickReady) return;
    quickReady = true;
    const section = $('#v9-quick-content');
    const list = element('div', '', 'v9-quick-work');
    for (const key of screening.order) {
      const data = screening.projects[key];
      const card = element('article', '', 'v9-quick-project');
      const action = element('a', data.title);
      action.href = '#project/' + key;
      action.addEventListener('click', event => {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        close(quick, true); screening.open(key, {trigger:origin});
      });
      const heading = element('h4'); heading.append(action);
      card.append(heading, element('p', data.role), element('p', data.description));
      list.append(card);
    }
    const portfolio = element('section'); portfolio.append(element('h3','Films and projects'), list);
    const context = element('section'); context.append(element('h3','About and experience'), element('p',$('.about-lead').textContent));
    const roles = element('ul', '', 'v9-quick-roles');
    $$('.experience-item').forEach(card => {
      const title = card.querySelector('h3,h4')?.textContent.trim();
      const employer = card.querySelector('h3 + p, h4 + p')?.textContent.trim();
      if (title) roles.append(element('li', title + (employer ? ' · ' + employer : '')));
    });
    context.append(roles);
    const toolkit = $$('.software-strip>div>span').map(x => x.textContent.trim());
    context.append(element('p', toolkit.join(' · ')));
    const photoSection = element('section'); photoSection.append(element('h3','Selected photographs'));
    const images = element('div', '', 'v9-quick-photos');
    const photos = JSON.parse($('#photo-data').textContent);
    [0, 3, 7].forEach(index => {
      const item = photos[index], tile = element('a');
      tile.href = item.original;
      const img = element('img'); img.alt = item.alt; img.src = item.variants[0].src; img.loading = 'lazy';
      img.width = item.width; img.height = item.height;
      tile.append(img, element('span', item.title)); images.append(tile);
      tile.addEventListener('click', event => {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault(); close(quick, true); $('.photo-open[data-photo="'+index+'"]')?.click();
      });
    });
    photoSection.append(images);
    const links = element('section'); links.append(element('h3','Contact'));
    const actions = element('div', '', 'v9-tool-actions');
    for (const kind of ['email','whatsapp','instagram','phone']) {
      const card = $('.contact-card--'+kind) || (kind === 'phone' && $('.contact-card[href^="tel:"]'));
      if (!card) continue;
      const link = element('a', kind[0].toUpperCase()+kind.slice(1), 'v9-utility');
      link.href = card.href;
      if (card.target) { link.target = card.target; link.rel = 'noopener noreferrer'; }
      actions.append(link);
    }
    links.append(actions);
    const marcel = element('section');
    const stage = element('a', 'Visit Marcel’s Toy Theatre', 'v9-utility');
    stage.href = '#marcel';
    stage.addEventListener('click', () => close(quick, true));
    marcel.append(element('h3', 'Playthings'), stage);
    section.append(portfolio, marcel, photoSection, context, links);
  }
  const quickOpen = $('#v9-quick-open'), helpOpen = $('#v9-help-open');
  quickOpen.addEventListener('click', () => { prepareQuickView(); open(quick, quickOpen); });
  helpOpen.addEventListener('click', () => open(help, helpOpen));
  $('#v9-efficiency-tools').hidden = false;
  const sound = window.tarixSound;
  const level = $('#v9-sound-level'), soundButton = $('#v9-help-sound');
  function soundLabel() {
    const enabled = !!sound?.state.enabled;
    level.value = String(Math.round(100 * (sound?.state.volume ?? .65)));
    setText($('#v9-sound-readout'), level.value + '%');
    soundButton.setAttribute('aria-pressed', String(enabled));
    setText(soundButton, enabled ? 'Interaction sounds on' : 'Interaction sounds off');
    soundButton.disabled = level.disabled = !sound?.supported;
  }
  soundLabel(); sound?.onChange(soundLabel);
  soundButton.addEventListener('click', () => sound.setEnabled(!sound.state.enabled));
  level.addEventListener('input', () => sound.setVolume(Number(level.value) / 100));
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.isComposing ||
        event.target.closest?.('input,textarea,select,video,audio,iframe,[contenteditable]:not([contenteditable="false"])')) return;
    const key = event.key.toLowerCase(), active = $('dialog[open]');
    if (key === 'm' && sound?.supported) {
      event.preventDefault(); sound.setEnabled(!sound.state.enabled);
    } else if (key === 'd' && !active) {
      event.preventDefault(); setDirector(!director(), true);
    } else if (key === '?' && (!active || active === help)) {
      event.preventDefault();
      if (help.open) close(help); else open(help);
    }
  });
  const names = {geralt:'The hidden companion',shutter:'The studio camera',clapper:'The closing slate'};
  on('discoveries', ({found, count}) => {
    setText($('#v9-discovery-count'), pad(count)+' / 03');
    const list = $('#v9-list-discoveries');
    list.replaceChildren(...Object.entries(names).map(([key, name]) =>
      element('li', (found.includes(key) ? 'Found · ' : 'Undiscovered · ') + name)));
    $('#v9-reset-discoveries').disabled = !count;
  });
  $('#v9-reset-discoveries').addEventListener('click', () => emit('discovery-reset'));
  emit('discovery-request');

  const dock = $('#v9-credits-dock'), button = $('#v9-credits-toggle'), credits = $('#v9-credits');
  let creditAnimation;
  on('cut', ({scene,take}) => {
    setText($('#v9-credits-slate'),'FINAL SLATE / SCENE '+pad(scene)+' · TAKE '+pad(take));
    dock.hidden = false;
  });
  function toggleCredits(open) {
    creditAnimation?.cancel();
    credits.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    setText(button, open ? 'Close credits' : 'Roll credits');
    if (open && motion.canMove()) creditAnimation = credits.animate([
      { opacity:0, transform:'translateY(10px)' },
      { opacity:1, transform:'none' }
    ], { duration:690, easing:'cubic-bezier(.22,.8,.26,1)' });
  }
  button.addEventListener('click', () => { toggleCredits(credits.hidden); play('reel'); });
  dock.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !credits.hidden) { event.preventDefault(); toggleCredits(false); button.focus(); }
  });
  $('#v9-credit-replay').addEventListener('click', () => {
    toggleCredits(false);
    const top = $('#hero-title');
    top.tabIndex = -1; top.focus({preventScroll:true});
  });
  motion.onChange(() => { if (!motion.canMove()) creditAnimation?.cancel(); });
})();
