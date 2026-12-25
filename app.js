// Contact page: the email becomes a link with a copy icon.
// This runs first, so the pages below are measured with their final text.
(() => {
  // The email is put together here instead of being written in the HTML,
  // so simple spam bots that only read the page source don't find it.
  const email = ['dbamir', 'outlook.com'].join('@');

  const link = document.createElement('a');
  link.className = 'email';
  link.href = 'mailto:' + email;
  link.textContent = email;

  const copy = document.createElement('button');
  copy.type = 'button';
  copy.className = 'copy';
  copy.title = 'Copy email';
  copy.setAttribute('aria-label', 'Copy email address');
  copy.innerHTML = `
    <svg class="sheets" viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="13" height="13" rx="3"/><path d="M4.5 15.5a2 2 0 0 1-2-2v-8a3 3 0 0 1 3-3h8a2 2 0 0 1 2 2"/></svg>
    <svg class="check" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5.5 5.5L20.5 6.5"/></svg>`;

  // Screen readers hear this; everyone else sees the checkmark.
  const status = document.createElement('span');
  status.className = 'sr-only';
  status.setAttribute('role', 'status');

  let timer = 0;
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(email);
    } catch { // copying isn't allowed here: select the address, ready to copy by hand
      getSelection().selectAllChildren(link);
      return;
    }
    copy.classList.add('is-copied');
    status.textContent = 'Email address copied';
    clearTimeout(timer);
    timer = setTimeout(() => {
      copy.classList.remove('is-copied');
      status.textContent = '';
    }, 2000);
  });

  document.querySelector('.mail').replaceChildren(link, copy, status);
})();

// First page: the time in Istanbul, next to the city
(() => {
  const time = document.querySelector('.time');
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const tick = () => {
    const now = clock.format(new Date());
    if (time.textContent !== now) time.textContent = now;
  };
  tick();
  setInterval(tick, 5000);
})();

// Skills wall: while the page is open, one group after another lights up in its color.
// Pointing at a skill or a group's name lights that group instead; tapping it keeps it lit
// until it's tapped again. With Reduce Motion, nothing changes by itself.
(() => {
  const page = document.getElementById('skills');
  const wall = page.querySelector('.wall');
  const head = page.querySelector('.groups');
  const buttons = [...head.querySelectorAll('button')];
  const groups = buttons.map((button) => button.dataset.group);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const STEP = 2600; // ms each group stays lit
  let turn = 0;
  let timer = 0;
  let kept = null;

  function light(group) {
    for (const part of [wall, head]) {
      if (group) part.dataset.lit = group;
      else delete part.dataset.lit;
    }
  }
  function play() {
    clearInterval(timer);
    if (kept) return light(kept);
    if (reduceMotion.matches) return light(null);
    light(groups[turn]);
    timer = setInterval(() => {
      turn = (turn + 1) % groups.length;
      light(groups[turn]);
    }, STEP);
  }
  const groupOf = (target) => {
    const part = target instanceof Element && target.closest('.wall li, .groups button');
    return part ? groups.find((group) => part.classList.contains(group)) : null;
  };
  function point(event) {
    if (event.pointerType !== 'mouse') return;
    const group = groupOf(event.target);
    if (!group) return;
    clearInterval(timer);
    turn = groups.indexOf(group); // carries on from here afterwards
    light(group);
  }
  for (const part of [wall, head]) {
    part.addEventListener('pointerover', point);
    part.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') play(); });
    part.addEventListener('click', (event) => {
      const group = groupOf(event.target);
      if (!group) return;
      kept = kept === group ? null : group;
      turn = groups.indexOf(group);
      buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.group === kept)));
      play();
    });
  }

  // Runs only while this page is the one on screen, starting from the first group each time.
  let open = false;
  new MutationObserver(() => {
    const now = page.classList.contains('is-active');
    if (now === open) return;
    open = now;
    turn = 0;
    if (open) play();
    else clearInterval(timer);
  }).observe(page, { attributes: true, attributeFilter: ['class'] });
})();

// Page transitions: every move between pages plays the same smooth, fully controlled
// animation, whether it comes from a mouse wheel, trackpad, swipe, key, link or page dot.
// Nothing can be dragged or scrolled by hand.
(() => {
  const deck = document.querySelector('.deck');
  const track = document.querySelector('.track');
  const pages = [...track.querySelectorAll('.page')];
  const dots = document.getElementById('dots');
  const dotButtons = [...dots.querySelectorAll('button')];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)'; // even, smooth start and finish
  const DURATION = 800; // ms, the same everywhere

  let index = Math.max(0, pages.findIndex((page) => '#' + page.id === location.hash));
  let busyUntil = 0;
  const animating = () => performance.now() < busyUntil;
  const height = () => deck.clientHeight;
  const clamp = (i) => Math.max(0, Math.min(pages.length - 1, i));

  // Each page is placed in whole screen-heights (percentages) relative to the current one,
  // so it always lines up exactly, even when a phone changes the screen size by itself.
  function place() {
    pages.forEach((page, i) => {
      page.style.transform = `translate3d(0, ${(i - index) * 100}%, 0)`;
    });
  }

  function setTransition(value) {
    pages.forEach((page) => { page.style.transition = value; });
  }

  function markActive() {
    pages.forEach((page, i) => page.classList.toggle('is-active', i === index));
    dotButtons.forEach((dot, i) => dot.setAttribute('aria-current', i === index ? 'true' : 'false'));
  }

  function go(next) {
    if (window.crashed) return; // after a crash, nothing moves until a refresh
    next = clamp(next);
    if (next === index) return;
    // Going down, the old page's content drifts up as it fades; going up, it drifts down.
    track.style.setProperty('--shift', next > index ? '-2.25rem' : '2.25rem');
    index = next;
    const duration = reduceMotion.matches ? 0 : DURATION;
    setTransition(duration ? `transform ${duration}ms ${EASE}` : 'none');
    track.style.setProperty('--delay', '320ms');
    place();
    busyUntil = performance.now() + duration;
    // With "Reduce Motion" turned on in the device settings, pages cross-fade instead of sliding.
    if (reduceMotion.matches && pages[index].animate) {
      pages[index].animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease' });
    }
    markActive();
    const url = index === 0 ? location.pathname + location.search : '#' + pages[index].id;
    history.replaceState(null, '', url);
  }

  // Pages never scroll. If a page's content is taller than the screen (small phones,
  // short windows), it's shrunk just enough to fit. Measured from layout sizes,
  // so the glide-in offsets don't count.
  function fit() {
    for (const page of pages) {
      const parts = [...page.children];
      parts.forEach((part) => { part.style.zoom = ''; });
      const style = getComputedStyle(page);
      let fixed = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      let content = 0;
      for (const part of parts) {
        content += part.offsetHeight;
        if (!part.matches('.intro-grid, .skills-inner, .contact-inner')) fixed += parseFloat(getComputedStyle(part).marginTop) || 0;
      }
      const scale = Math.min(1, ((page.clientHeight - fixed) / content) * 0.98);
      if (scale < 1) parts.forEach((part) => { part.style.zoom = scale.toFixed(3); });
    }
  }

  // Mouse wheel and trackpad.
  // A trackpad flick keeps sending scroll events for a second or more. One flick turns
  // one page; the rest of it is ignored. A new flick (scrolling speeding up again) counts.
  let lastWheelAt = -Infinity;
  let gestureUsed = false;
  let gestureSum = 0;
  const recent = [];
  const average = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const speedingUp = () =>
    recent.length >= 6 && average(recent.slice(-2)) > average(recent.slice(-6, -2)) * 1.6 && average(recent.slice(-2)) > 10;

  addEventListener('wheel', (event) => {
    if (event.ctrlKey) { // ctrl + wheel and trackpad pinch would zoom the page
      event.preventDefault();
      return;
    }
    const now = performance.now();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height() : 1;
    const dy = event.deltaY * unit;
    const dx = event.deltaX * unit;
    event.preventDefault();
    if (now - lastWheelAt > 180) {
      gestureUsed = false;
      gestureSum = 0;
      recent.length = 0;
    }
    lastWheelAt = now;
    if (Math.abs(dx) > Math.abs(dy)) return; // no sideways scrolling
    recent.push(Math.abs(dy));
    if (recent.length > 12) recent.shift();
    if (gestureUsed && !animating() && speedingUp()) {
      gestureUsed = false;
      gestureSum = 0;
    }
    if (gestureUsed || animating()) return;
    gestureSum += dy;
    // Tiny nudges don't turn the page. A single mouse-wheel click always does,
    // even in browsers that report it as only a few pixels.
    const firstEvent = recent.length === 1;
    if (Math.abs(gestureSum) < 25 && !(firstEvent && Math.abs(dy) >= 4)) return;
    gestureUsed = true;
    go(index + Math.sign(gestureSum));
  }, { passive: false });

  // Touch: the page never follows the finger. A swipe up or down simply plays
  // the same controlled glide as on a computer.
  const zoomedIn = () => window.visualViewport && visualViewport.scale > 1.01;
  let touch = null;

  deck.addEventListener('touchstart', (event) => {
    const t = event.touches[0];
    touch = event.touches.length === 1 && !zoomedIn() ? { x0: t.clientX, y0: t.clientY, time: event.timeStamp } : null;
  }, { passive: true });

  deck.addEventListener('touchmove', (event) => {
    event.preventDefault(); // nothing moves under the finger
    if (event.touches.length !== 1) touch = null; // two fingers: not a swipe
  }, { passive: false });

  // No pinch-zooming anywhere: Safari ignores the viewport tag's user-scalable=no,
  // so its pinch gestures and two-finger moves are cancelled here.
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
  }
  document.addEventListener('touchmove', (event) => {
    if (event.touches.length > 1) event.preventDefault();
  }, { passive: false });

  deck.addEventListener('touchend', (event) => {
    if (!touch) return;
    const t = event.changedTouches[0];
    const dy = t.clientY - touch.y0;
    const dx = t.clientX - touch.x0;
    const speed = Math.abs(dy) / Math.max(1, event.timeStamp - touch.time);
    touch = null;
    if (Math.abs(dy) < Math.abs(dx)) return; // sideways
    const swiped = Math.abs(dy) >= 40 || (Math.abs(dy) >= 15 && speed >= 0.3); // a real swipe, not a tap
    if (!swiped || animating()) return;
    go(index + (dy < 0 ? 1 : -1));
  });
  deck.addEventListener('touchcancel', () => { touch = null; });

  // Keyboard
  addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target;
    let next;
    switch (event.key) {
      case 'ArrowDown': case 'PageDown': next = index + 1; break;
      case 'ArrowUp': case 'PageUp': next = index - 1; break;
      case 'Home': next = 0; break;
      case 'End': next = pages.length - 1; break;
      case ' ':
        if (target instanceof Element && target.closest('button, a')) return; // space still presses buttons
        next = index + (event.shiftKey ? -1 : 1);
        break;
      default: return;
    }
    event.preventDefault();
    if (!animating()) go(next);
  });

  // "contact ↓" link and page dots
  for (const link of deck.querySelectorAll('a[href^="#"]')) {
    link.addEventListener('click', (event) => {
      const i = pages.indexOf(document.querySelector(link.getAttribute('href')));
      if (i < 0) return;
      event.preventDefault();
      go(i);
    });
  }
  dotButtons.forEach((dot, i) => dot.addEventListener('click', () => go(i)));

  // Tabbing to something on the other page moves to that page.
  deck.addEventListener('focusin', (event) => {
    const i = pages.indexOf(event.target.closest('.page'));
    if (i >= 0 && i !== index) go(i);
  });
  // The frame itself must never scroll (browsers sometimes try when focusing things).
  deck.addEventListener('scroll', () => {
    if (deck.scrollTop || deck.scrollLeft) deck.scrollTo(0, 0);
  });

  // Re-fit the pages when the window or phone rotates or resizes.
  addEventListener('resize', fit);
  window.visualViewport?.addEventListener('resize', fit);

  // Phones sometimes nudge the whole page. Put it back exactly where it belongs.
  addEventListener('scroll', () => {
    if (scrollX || scrollY) scrollTo(0, 0);
  }, { passive: true });

  // The photo is only shown once it's downloaded and decoded, then it glides in.
  const photoBox = document.querySelector('.portrait-wrap');
  const photo = photoBox && photoBox.querySelector('img');
  if (photo) {
    const showPhoto = () => photoBox.classList.add('is-loaded');
    (photo.decode ? photo.decode() : Promise.resolve()).then(showPhoto, showPhoto);
  }

  // Once the photo has fully glided in, it starts floating gently (.is-floating in the CSS).
  // The float turns back from the way the photo came in: after rising into place (page load)
  // it starts by sinking; after dropping into place (coming back from the contact page) it
  // starts by rising (.float-rise). It only stops after its page has slid off screen, so the
  // float never overlaps the glide-in and its start and stop are never seen. Not with Reduce
  // Motion (there's no glide to wait for), nor when the page had to be shrunk to fit: Safari
  // mis-draws moving things inside shrunk content.
  if (photoBox) {
    const aboutPage = photoBox.closest('.page');
    let droppedIn = false;
    photoBox.addEventListener('transitionrun', (event) => {
      if (event.target !== photoBox || event.propertyName !== 'transform' || !aboutPage.classList.contains('is-active')) return;
      // Where the glide starts: above its spot (negative) means it's dropping in.
      droppedIn = new DOMMatrixReadOnly(getComputedStyle(photoBox).transform).m42 < 0;
    });
    photoBox.addEventListener('transitionend', (event) => {
      if (event.target !== photoBox || event.propertyName !== 'transform') return;
      const arrived = aboutPage.classList.contains('is-active') && photoBox.classList.contains('is-loaded');
      const shrunk = Boolean(photoBox.closest('.intro-grid').style.zoom);
      if (arrived && !shrunk && !window.crashed) {
        photoBox.classList.toggle('float-rise', droppedIn);
        photoBox.classList.add('is-floating');
      }
    });
    aboutPage.addEventListener('transitionend', (event) => {
      if (event.target === aboutPage && event.propertyName === 'transform' && !aboutPage.classList.contains('is-active')) {
        photoBox.classList.remove('is-floating', 'float-rise');
      }
    });
  }

  // Start: show the first page, then let its content glide in.
  fit();
  setTransition('none');
  track.style.setProperty('--delay', '150ms');
  place();
  dots.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(markActive));
  window.pagesReady = true;
})();

// Easter egg, typing "crash" on any page: the page glitches in bursts that keep getting stronger,
// switches off like an old TV, then "dies" into a fake 404 until it's refreshed. Purely for fun.
(() => {
  const root = document.documentElement;
  const deck = document.querySelector('.deck');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const random = (min, max) => min + Math.random() * (max - min);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const GLITCH_MS = 1700;

  // Copies of the page, each showing one thin strip shifted sideways: the "torn signal" look
  function makeSlices(count) {
    const layer = document.createElement('div');
    layer.className = 'glitch-slices';
    layer.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < count; i++) {
      const copy = deck.cloneNode(true);
      copy.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
      copy.classList.add('glitch-slice');
      copy.inert = true;
      copy.hidden = true;
      layer.append(copy);
    }
    document.body.append(layer);
    return layer;
  }

  // TV static: a small canvas of random grey pixels, stretched over the screen
  function makeNoise() {
    const canvas = document.createElement('canvas');
    canvas.className = 'glitch-noise';
    canvas.width = 160;
    canvas.height = 100;
    document.body.append(canvas);
    const ctx = canvas.getContext('2d');
    const frame = ctx && ctx.createImageData(canvas.width, canvas.height);
    canvas.draw = (opacity) => {
      if (!frame) return;
      const d = frame.data;
      for (let i = 0; i < d.length; i += 4) {
        const v = (Math.random() * 255) | 0;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 255;
      }
      ctx.putImageData(frame, 0, 0);
      canvas.style.opacity = opacity;
    };
    return canvas;
  }

  function show404() {
    const screen = document.createElement('div');
    screen.className = 'crash-404';
    screen.setAttribute('role', 'alert');
    screen.innerHTML = `
      <div>
        <h1 class="glitch" data-text="404">404</h1>
        <p class="crash-title">page not found<span class="crash-cursor">_</span></p>
        <p class="crash-hint">you crashed it. <button type="button">refresh</button> to bring it back.</p>
      </div>`;
    screen.querySelector('button').addEventListener('click', () => location.reload());
    document.body.append(screen);
    document.title = '404 · Not Found';
  }

  window.crashSite = () => {
    if (window.crashed) return;
    window.crashed = true;
    document.activeElement?.blur?.();
    root.classList.add('crashing');

    if (reduceMotion.matches) { // no shaking for people who turned motion off
      deck.style.transition = 'opacity 0.4s ease';
      deck.style.opacity = '0';
      setTimeout(show404, 400);
      return;
    }

    const slices = makeSlices(4);
    const bars = document.createElement('div'); // inverted bars that flash across the screen
    bars.className = 'glitch-bars';
    for (let i = 0; i < 6; i++) bars.append(document.createElement('span'));
    document.body.append(bars);
    const noise = makeNoise();
    const scan = document.createElement('div'); // screen lines
    scan.className = 'glitch-scan';
    document.body.append(scan);
    const tints = ['none', 'none', 'hue-rotate(90deg) saturate(4)', 'hue-rotate(-100deg) saturate(4)', 'invert(1)', 'contrast(2.5) saturate(0)'];

    const start = performance.now();
    const timer = setInterval(() => {
      const progress = Math.min(1, (performance.now() - start) / GLITCH_MS);
      const strength = 0.2 + 0.8 * progress ** 1.5;
      // Real glitches come in bursts: some moments calm, more of them wild as it builds up
      const burst = Math.random() < 0.35 + 0.6 * progress;
      const s = burst ? strength : strength * 0.15;
      const split = random(1, 9) * s;
      // Late on, the picture sometimes jumps vertically, like a TV losing its signal
      const jump = burst && progress > 0.45 && Math.random() < 0.12 ? random(-0.18, 0.18) * innerHeight : 0;
      deck.style.transform = `translate3d(${random(-12, 12) * s}px, ${random(-4, 4) * s + jump}px, 0)`;
      deck.style.filter = burst
        ? `drop-shadow(${split}px 0 0 rgba(109, 40, 217, 0.85)) drop-shadow(${-split}px 0 0 rgba(0, 240, 255, 0.8))` +
          (progress > 0.6 && Math.random() < 0.08 ? ' invert(1)' : '')
        : 'none';
      deck.style.opacity = Math.random() < 0.06 * s ? '0.25' : '1';

      for (const slice of slices.children) {
        const on = burst && Math.random() < 0.3 + 0.6 * s;
        slice.hidden = !on;
        if (!on) continue;
        const top = random(0, 96);
        const height = random(0.8, 2 + 14 * s);
        slice.style.clipPath = `inset(${top}% 0 ${Math.max(0, 100 - top - height)}% 0)`;
        slice.style.transform = `translate3d(${random(-1, 1) * 70 * s}px, 0, 0)`;
        slice.style.filter = pick(tints);
      }
      for (const bar of bars.children) {
        const on = burst && Math.random() < 0.15 + 0.35 * s;
        bar.style.opacity = on ? '1' : '0';
        if (!on) continue;
        bar.style.top = `${random(0, 100)}%`;
        bar.style.height = `${random(0.2, 0.6 + 3 * s)}%`;
        bar.style.transform = `translateX(${random(-30, 30) * s}%)`;
      }
      noise.draw(burst ? (0.05 + 0.3 * s).toFixed(2) : '0.04');
      scan.style.opacity = (0.3 + 0.7 * progress).toFixed(2);
    }, 50);

    // Then switch off like an old TV: a white flash squashes into a glowing line,
    // then a dot, then dark. After a beat of black, the 404 flickers on.
    setTimeout(() => {
      clearInterval(timer);
      for (const layer of [slices, bars, noise, scan]) layer.remove();
      deck.style.transform = '';
      deck.style.filter = '';
      root.classList.add('crt-off');
      const crt = document.createElement('div');
      crt.className = 'crt';
      document.body.append(crt);
      setTimeout(() => { deck.style.opacity = '0'; }, 70);
      if (!crt.animate) {
        setTimeout(show404, 900);
        return;
      }
      crt.animate([
        { opacity: 0, transform: 'scale(1, 1)' },
        { opacity: 1, transform: 'scale(1, 1)', offset: 0.1 },
        { opacity: 1, transform: 'scale(1, 0.006)', offset: 0.45 },
        { opacity: 1, transform: 'scale(0.003, 0.006)', offset: 0.8 },
        { opacity: 0, transform: 'scale(0, 0)' },
      ], { duration: 750, easing: 'cubic-bezier(0.6, 0, 0.4, 1)', fill: 'forwards' }).onfinish = () => {
        crt.remove();
        setTimeout(show404, 250);
      };
    }, GLITCH_MS);
  };

  let typed = '';
  addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.key.length !== 1) return;
    typed = (typed + event.key.toLowerCase()).slice(-5);
    if (typed === 'crash') window.crashSite();
  });
})();
