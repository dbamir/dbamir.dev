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

// Contact page: the color box that slides up over each link (.box in the CSS). It shows the word a
// second time, in the box's text color. That one is drawn by the CSS, so it's never selected or copied.
for (const link of document.querySelectorAll('.say a')) {
  const [box, rise, face] = ['box', 'rise', 'face'].map((name) => {
    const part = document.createElement('span');
    part.className = name;
    return part;
  });
  box.setAttribute('aria-hidden', 'true');
  face.dataset.text = link.textContent;
  rise.append(face);
  box.append(rise);
  link.append(box);
}

// First page: the description types itself out as fast as I really type, once per visit.
// The speed is from my best 1-minute test on Monkeytype, so it updates by itself after a new
// record. If Monkeytype can't be reached, the number in the HTML is used. With Reduce Motion, the
// description is simply there.
(() => {
  const PROFILE = 'https://api.monkeytype.com/users/amirpzq/profile';
  const START = 700; // ms before the first letter, while the page is still gliding in
  const page = document.getElementById('about');
  const role = page.querySelector('.role');
  const number = document.getElementById('wpm');
  let speed = Number(number.textContent); // words per minute

  fetch(PROFILE, { credentials: 'omit', referrerPolicy: 'no-referrer' })
    .then((answer) => answer.json())
    .then(({ data }) => {
      const best = Math.max(...data.personalBests.time['60'].map((test) => test.wpm));
      if (!(best >= 20 && best <= 300)) return;
      speed = best;
      number.textContent = Math.round(best);
    })
    .catch(() => {}); // keep the number we have

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const text = role.textContent;
  const typed = document.createElement('span');
  const rest = document.createElement('span');
  typed.className = 'typed is-idle';
  rest.className = 'rest';
  let count = 0; // letters typed so far
  let timer = 0;
  let frame = 0;
  let done = false;

  const show = () => {
    typed.textContent = text.slice(0, count);
    rest.textContent = text.slice(count);
  };
  const stop = () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
  };
  const finish = () => {
    stop();
    done = true;
    role.textContent = text;
  };
  function type() {
    typed.classList.remove('is-idle');
    let last = performance.now();
    let letters = count;
    const step = (now) => {
      // One word counts as five letters, like in every typing test. After a pause (the tab was
      // in the background) it goes on where it was.
      letters += Math.min(250, Math.max(0, now - last)) * speed * 5 / 60000;
      last = now;
      const next = Math.min(text.length, Math.floor(letters));
      if (next !== count) {
        count = next;
        show();
      }
      if (count < text.length) {
        frame = requestAnimationFrame(step);
        return;
      }
      typed.classList.add('is-idle'); // the cursor blinks once more, then it's gone
      timer = setTimeout(finish, 1500);
    };
    frame = requestAnimationFrame(step);
  }

  show();
  role.replaceChildren(typed, rest);
  // Nothing changes while the pages are moving. Whoever left halfway finds the whole line later.
  document.addEventListener('pagemove', stop);
  document.addEventListener('pagerest', () => {
    if (done) return;
    if (page.classList.contains('is-active')) timer = setTimeout(type, count ? 0 : START);
    else if (count) finish();
  });
})();

// Skills wall: while the page is open, one group after another lights up in its color.
// Pointing at, clicking or tapping a skill or a group's dot lights that group. It stays a bit
// longer, then the tour carries on from there. With Reduce Motion, nothing changes by itself.
(() => {
  const page = document.getElementById('skills');
  const wall = page.querySelector('.wall');
  const head = page.querySelector('.skills-head');
  const buttons = [...head.querySelectorAll('button')];
  const names = [...wall.children];
  const groups = buttons.map((button) => button.dataset.group);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const STEP = 2600; // ms each group stays lit
  const HOLD = 4000; // ms a group stays lit after it was chosen by hand
  let turn = 0;
  let timer = 0;

  let resting = false; // this page is on screen and has stopped moving

  // from: the tapped name. The color then starts there and spreads outwards to the rest of its group.
  function light(group, from) {
    if (wall.dataset.lit === (group || undefined)) return;
    const middle = (el) => {
      const box = el.getBoundingClientRect();
      return [box.x + box.width / 2, box.y + box.height / 2];
    };
    const start = from && middle(from);
    const waits = names.map((name) => {
      if (!start || !name.classList.contains(group)) return 0;
      const [x, y] = middle(name);
      return Math.min(260, Math.round(Math.hypot(x - start[0], y - start[1]) * 0.8)); // ms
    });
    names.forEach((name, i) => name.style.setProperty('--wait', `${waits[i]}ms`));
    for (const part of [wall, head]) part.style.setProperty('--fade', start ? '0.22s' : '0.5s');
    for (const part of [wall, head]) {
      if (group) part.dataset.lit = group;
      else delete part.dataset.lit;
    }
  }
  // Lights the next group after a while, and so on
  function wait(ms) {
    clearTimeout(timer);
    if (reduceMotion.matches) return;
    timer = setTimeout(() => {
      turn = (turn + 1) % groups.length;
      light(groups[turn]);
      wait(STEP);
    }, ms);
  }
  function choose(group, from) {
    turn = groups.indexOf(group);
    light(group, from);
    if (resting) wait(HOLD);
  }
  const partOf = (target) => (target instanceof Element ? target.closest('.wall li, .groups button') : null);
  const groupOf = (target) => {
    const part = partOf(target);
    return part ? groups.find((group) => part.classList.contains(group)) : null;
  };
  for (const part of [wall, head]) {
    part.addEventListener('pointermove', (event) => { // real mouse moves only, not the page sliding under it
      const group = event.pointerType === 'mouse' && resting && groupOf(event.target);
      if (group) choose(group);
    });
    part.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'mouse' && resting) wait(STEP);
    });
    part.addEventListener('click', (event) => {
      const group = groupOf(event.target);
      if (group) choose(group, partOf(event.target));
    });
  }

  // Runs only while this page is on screen and still. Its colors never change while the pages
  // are moving, which would make the slide stutter: they freeze when the page leaves and go
  // back to the first group once it's out of sight.
  const reset = () => {
    turn = 0;
    light(reduceMotion.matches ? null : groups[0]);
  };
  reset();
  document.addEventListener('pagemove', () => {
    resting = false;
    clearTimeout(timer);
  });
  document.addEventListener('pagerest', () => {
    resting = page.classList.contains('is-active');
    if (resting) wait(STEP);
    else reset();
  });
})();

// Touch: whatever is under the finger reacts at once (.is-pressed in the CSS), like hovering does
// with a mouse. A swipe that happens to start on a link doesn't set it off, and after a quick
// tap it stays long enough to be seen. A tapped contact or Monkeytype link opens once its color has fully
// appeared and stood still for a moment.
(() => {
  const WAIT = 60; // ms the finger has to rest before it counts as a press
  const SHOW = 420; // ms a press can be seen at least
  const OPEN = 600; // ms from the tap to opening the link. Safari only allows it within a second.
  let press = null;
  let last = null; // the press before, which may still be showing

  const show = (p) => {
    clearTimeout(p.timer);
    p.shownAt ??= performance.now();
    p.part.classList.add('is-pressed');
  };
  const hide = (p) => {
    clearTimeout(p.timer);
    p.part.classList.remove('is-pressed');
  };
  const cancel = () => {
    if (press) hide(press);
    press = null;
  };
  let opening = null; // the link that's about to open
  const stopOpening = () => {
    if (!opening) return;
    clearTimeout(opening.wait);
    hide(opening);
    opening = null;
  };

  document.addEventListener('touchstart', (event) => {
    cancel();
    const part = event.target instanceof Element && event.target.closest('.say a, .speed a, .copy, .next, .wall li');
    if (opening && opening.part !== part) stopOpening(); // changed their mind
    if (!part || event.touches.length !== 1) return;
    if (last && last.part === part) clearTimeout(last.timer); // tapped again: the new press decides
    const { clientX: x, clientY: y } = event.touches[0];
    const p = press = last = { part, x, y };
    p.timer = setTimeout(show, WAIT, p);
  }, { passive: true });
  document.addEventListener('touchmove', (event) => {
    const t = event.touches[0];
    if (press && Math.hypot(t.clientX - press.x, t.clientY - press.y) > 10) cancel();
  }, { passive: true });
  document.addEventListener('touchend', () => {
    if (!press) return;
    const p = press;
    press = null;
    p.endedAt = performance.now();
    show(p);
    p.timer = setTimeout(hide, Math.max(0, SHOW - (performance.now() - p.shownAt)), p);
  });
  document.addEventListener('touchcancel', cancel);
  document.addEventListener('pagemove', () => { cancel(); stopOpening(); });

  let ours = false; // the click below, not a finger's
  const direct = new Set(); // links the browser didn't open when we asked: a tap opens them right away
  document.addEventListener('click', (event) => {
    const link = event.target instanceof Element && event.target.closest('.say a, .speed a');
    const p = last;
    const tapped = link && !ours && p && p.part === link && performance.now() - p.endedAt < 700;
    if (!tapped || direct.has(link)) return; // mouse and keyboard: opens as usual
    if (opening) { // tapped again: open it now
      clearTimeout(opening.wait);
      opening = null;
      return;
    }
    event.preventDefault();
    clearTimeout(p.timer); // the color stays until the link has opened
    opening = p;
    p.wait = setTimeout(() => {
      opening = null;
      ours = true;
      link.click(); // the real link, so it opens exactly like it always does
      ours = false;
      p.timer = setTimeout(hide, 300, p);
      setTimeout(() => { if (document.visibilityState === 'visible') direct.add(link); }, 1500);
    }, OPEN);
  });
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
  let moving = false;
  let queued = null; // where to go next, asked for while the pages were still moving
  const height = () => deck.clientHeight;
  const clamp = (i) => Math.max(0, Math.min(pages.length - 1, i));

  // The pages are stacked below each other in one long strip, and only the strip moves: a single
  // animation, so the pages can't drift apart. It moves in whole screen-heights (percentages),
  // so it always lines up exactly, even when a phone changes the screen size by itself.
  pages.forEach((page, i) => {
    page.style.top = `${i * 100}%`;
    page.style.bottom = `${i * -100}%`;
  });
  function place() {
    track.style.transform = `translate3d(0, ${index * -100}%, 0)`;
    pages.forEach((page, i) => {
      // Content always travels the same way as its page: pages below wait with their content
      // a bit lower, so it rises into place; pages above wait with it a bit higher.
      if (i !== index) page.style.setProperty('--shift', i < index ? '-2.25rem' : '2.25rem');
    });
  }

  function setTransition(value) {
    track.style.transition = value;
  }

  function markActive() {
    pages.forEach((page, i) => page.classList.toggle('is-active', i === index));
    dotButtons.forEach((dot, i) => dot.setAttribute('aria-current', i === index ? 'true' : 'false'));
  }

  // A move always plays to the end. Asking for another one meanwhile isn't lost:
  // it starts the moment this one lands.
  function go(next) {
    if (window.crashed) return; // after a crash, nothing moves until a refresh
    next = clamp(next);
    if (moving) {
      queued = next;
      return;
    }
    if (next === index) return;
    index = next;
    moving = true;
    document.dispatchEvent(new Event('pagemove'));
    const duration = reduceMotion.matches ? 0 : DURATION;
    setTransition(duration ? `transform ${duration}ms ${EASE}` : 'none');
    track.style.setProperty('--delay', '320ms');
    place();
    // With "Reduce Motion" turned on in the device settings, pages cross-fade instead of sliding.
    if (reduceMotion.matches && pages[index].animate) {
      pages[index].animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease' });
    }
    markActive();
    // Let go of a link or button on the page that's leaving. Otherwise the browser focuses it
    // again when you come back to this tab, and the pages would slide back to it by themselves.
    const focused = document.activeElement;
    const focusedPage = focused && focused.closest('.page');
    if (focusedPage && focusedPage !== pages[index]) focused.blur();
    if (duration) landing = setTimeout(land, duration + 250); // in case the browser never says it's done
    else land();
  }
  let landing = 0;
  track.addEventListener('transitionend', (event) => {
    if (event.target === track && event.propertyName === 'transform' && moving) land();
  });
  function land() {
    clearTimeout(landing);
    moving = false;
    // The address changes once everything stands still: Safari redraws its address bar for it.
    const url = index === 0 ? location.pathname + location.search : '#' + pages[index].id;
    try { history.replaceState(null, '', url); } catch {} // Safari refuses after 100 changes in 30 s
    const next = queued;
    queued = null;
    if (next !== null && next !== index) go(next);
    else document.dispatchEvent(new Event('pagerest'));
  }
  // One page down (1) or up (-1), counted from where the pages are already heading.
  const step = (direction) => go((queued ?? index) + direction);

  // Pages never scroll. If a page's content is taller than the screen (very short windows), the
  // page is laid out on a bigger sheet that's scaled down to the screen. Not with CSS zoom:
  // Safari makes zoomed content jump when it finishes gliding in. Measured from layout sizes,
  // so the glide-in offsets don't count.
  function fit() {
    for (const page of pages) {
      page.style.width = page.style.height = page.style.transform = '';
      const style = getComputedStyle(page);
      let needed = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      for (const part of page.children) {
        needed += part.offsetHeight;
        if (!part.matches('.intro-grid, .skills-inner, .contact-inner')) needed += parseFloat(getComputedStyle(part).marginTop) || 0;
      }
      const scale = Math.floor((page.clientHeight / needed) * 1000) / 1000;
      if (scale >= 1) continue;
      page.style.width = page.style.height = `${100 / scale}%`;
      page.style.transform = `scale(${scale})`;
    }
  }

  // Mouse wheel and trackpad.
  // A trackpad flick keeps sending scroll events for a second or more. One flick turns one
  // page; the rest of it is ignored. It's a new flick when there was a pause, when it goes the
  // other way, or when the scrolling had clearly slowed down and then clearly speeds up again.
  // Speed is measured per millisecond, using the time each event really happened: a browser
  // that's busy for a moment delivers events late or lumped into one, which must not look
  // like a pause and a new flick.
  let lastWheelAt = -Infinity;
  let flick = null;

  addEventListener('wheel', (event) => {
    event.preventDefault(); // also stops ctrl + wheel and trackpad pinch, which would zoom the page
    if (event.ctrlKey) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height() : 1;
    const dy = event.deltaY * unit;
    const dx = event.deltaX * unit;
    const gap = event.timeStamp - lastWheelAt;
    lastWheelAt = event.timeStamp;
    const lumped = flick && flick.events > 5 && Math.sign(dy) === flick.turned && gap < 600 && Math.abs(dy) / gap > flick.speed / 4;
    if (gap > 180 && !lumped) flick = null;
    if (!dy || Math.abs(dx) > Math.abs(dy)) return; // no sideways scrolling
    const first = !flick;
    flick ??= { events: 0, turned: 0, sum: 0, back: 0, speed: 0, peak: 0, low: 0 };

    // Average speed over the last 50 ms or so, in pixels per millisecond
    const passed = Math.max(4, gap);
    flick.events += 1;
    flick.speed += (1 - Math.exp(-passed / 50)) * (Math.abs(dy) / passed - flick.speed);

    if (flick.turned) {
      // The other way: momentum never turns around by itself, so this is a new flick.
      flick.back = Math.sign(dy) === flick.turned ? 0 : flick.back + dy;
      if (flick.speed >= flick.peak) flick.peak = flick.low = flick.speed; // still speeding up
      else flick.low = Math.min(flick.low, flick.speed);
      const again = flick.low < flick.peak * 0.6 && flick.speed > flick.low * 2 && flick.speed > flick.low + 0.3;
      if (Math.abs(flick.back) < 25 && !again) return;
      flick.turned = 0;
      flick.sum = flick.back;
      flick.back = 0;
    }
    flick.sum += dy;
    // Tiny nudges don't turn the page. A single mouse-wheel click always does,
    // even in browsers that report it as only a few pixels.
    if (Math.abs(flick.sum) < 25 && !(first && Math.abs(dy) >= 4)) return;
    flick.turned = Math.sign(flick.sum);
    flick.peak = flick.low = flick.speed;
    step(flick.turned);
  }, { passive: false });

  // Touch: the page never follows the finger. A swipe up or down simply plays
  // the same controlled glide as on a computer. It starts as soon as the swipe is clear,
  // without waiting for the finger to lift. One swipe turns one page, however long it is.
  const zoomedIn = () => window.visualViewport && visualViewport.scale > 1.01;
  let touch = null;

  deck.addEventListener('touchstart', (event) => {
    const t = event.touches[0];
    touch = event.touches.length === 1 && !zoomedIn() ? { x0: t.clientX, y0: t.clientY, time: event.timeStamp } : null;
  }, { passive: true });

  deck.addEventListener('touchmove', (event) => {
    event.preventDefault(); // nothing moves under the finger
    if (event.touches.length !== 1) touch = null; // two fingers: not a swipe
    if (!touch) return;
    const dy = event.touches[0].clientY - touch.y0;
    const dx = event.touches[0].clientX - touch.x0;
    if (Math.abs(dy) < 28 || Math.abs(dy) < Math.abs(dx) * 1.2) return;
    touch = null;
    step(dy < 0 ? 1 : -1);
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
    if (swiped) step(dy < 0 ? 1 : -1);
  });
  deck.addEventListener('touchcancel', () => { touch = null; });

  // Keyboard
  addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target;
    let move;
    switch (event.key) {
      case 'ArrowDown': case 'PageDown': move = () => step(1); break;
      case 'ArrowUp': case 'PageUp': move = () => step(-1); break;
      case 'Home': move = () => go(0); break;
      case 'End': move = () => go(pages.length - 1); break;
      case ' ':
        if (target instanceof Element && target.closest('button, a')) return; // space still presses buttons
        move = () => step(event.shiftKey ? -1 : 1);
        break;
      default: return;
    }
    event.preventDefault();
    if (!(event.repeat && moving)) move(); // a held key doesn't pile up moves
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
  // The address was changed by hand to another page, like /#contact
  addEventListener('hashchange', () => {
    const i = location.hash ? pages.findIndex((page) => '#' + page.id === location.hash) : 0;
    if (i >= 0) go(i);
  });
  // The frame and the pages themselves must never scroll (browsers sometimes try when focusing things).
  for (const box of [deck, ...pages]) {
    box.addEventListener('scroll', () => {
      if (box.scrollTop || box.scrollLeft) box.scrollTo(0, 0);
    });
  }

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
      const shrunk = Boolean(aboutPage.style.transform);
      if (arrived && !shrunk && !window.crashed) {
        photoBox.classList.toggle('float-rise', droppedIn);
        photoBox.classList.add('is-floating');
      }
    });
    document.addEventListener('pagerest', () => {
      if (!aboutPage.classList.contains('is-active')) photoBox.classList.remove('is-floating', 'float-rise');
    });
  }

  // Start: show the first page, then let its content glide in.
  fit();
  setTransition('none');
  track.style.setProperty('--delay', '150ms');
  place();
  dots.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    markActive();
    if (!moving) document.dispatchEvent(new Event('pagerest'));
  }));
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
