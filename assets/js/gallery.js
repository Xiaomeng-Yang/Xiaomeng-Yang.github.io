/* Gallery page (gallery.html): the paintings listed on the page, shown two ways.
   Orbit, the default: they float round a ring that turns slowly, seen a little from above, and
   the one passing the front comes forward. Drag, scroll or use the arrow keys to turn it; the
   paintings swirl out of the middle when the page opens and when the filter changes.
   Wall: all of them in columns, which is also how the page looks without JavaScript. Nothing
   moves there but the paintings coming in.
   A painting opens in a viewer that flies it up from where it was; arrow keys, swipes and the
   buttons step through the others in the same filter.
   For visitors whose system asks for reduced motion it starts on the Wall and nothing moves on
   its own. The pause button stops all motion too. The animation only runs while something moves. */
(function () {
  'use strict';

  var reduce = false;
  try { reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  var root = document.documentElement;
  var wall = document.getElementById('paintings');
  var orbitEl = document.getElementById('orbit');
  var viewer = document.getElementById('viewer');
  if (!wall || !orbitEl || !viewer) return;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mod(v, n) { return ((v % n) + n) % n; }
  function wrap(v, n) { v = mod(v, n); return v >= n / 2 ? v - n : v; }    // into [-n/2, n/2)
  function smooth(k) { return k * k * (3 - 2 * k); }
  function easeOut(k) { return 1 - (1 - k) * (1 - k) * (1 - k); }
  function easeIn(k) { return k * k * k; }
  function n2(v) { return Math.round(v * 100) / 100; }
  function two(v) { return (v < 10 ? '0' : '') + v; }
  function now() { return performance.now(); }
  function textOf(el, sel) { var n = el.querySelector(sel); return n ? n.textContent.trim() : ''; }

  // ---------- The paintings, read from the list ----------
  var items = [];
  var lis = wall.querySelectorAll('.g-item');
  for (var i = 0; i < lis.length; i++) {
    var li = lis[i], link = li.querySelector('a'), img = li.querySelector('img');
    if (!link || !img) continue;
    var size = (link.getAttribute('data-size') || '').split('x');
    items.push({
      li: li,
      link: link,
      title: textOf(li, '.g-name'),
      meta: textOf(li, '.g-meta'),
      series: li.getAttribute('data-series') || '',
      paper: li.classList.contains('g-paper'),
      thumb: img.getAttribute('src'),
      full: link.getAttribute('href'),
      w: +img.getAttribute('width') || 1,
      h: +img.getAttribute('height') || 1,
      fullW: +size[0] || 0
    });
  }
  if (!items.length) return;

  var filter = 'all';
  var list = items.slice();          // the paintings in the current filter, in page order
  var view = '';                     // 'orbit' or 'wall'
  var paused = false;
  var viewerOpen = false;
  var lastPointerDown = -1e9;
  var muteFocus = false;             // focus moved by the page itself, not by the visitor

  document.addEventListener('pointerdown', function () { lastPointerDown = now(); }, true);

  // =====================================================================
  // Orbit
  // =====================================================================
  var stage = orbitEl.querySelector('.g-stage');
  var hud = document.getElementById('hud');
  var hint = document.getElementById('hint');
  var nowBox = document.getElementById('now');
  var nowMeta = document.getElementById('now-meta');
  var nowTitle = document.getElementById('now-title');
  var pauseBtn = document.getElementById('pause');

  var cards = [];                    // one per painting, made once
  var active = [];                   // the cards in the current set; card.k is the place in it
  var N = 0;

  // How far the ring has turned: s counts paintings, and the one at s (rounded) is in front.
  var s = 0, v = 0, mode = 'rest', target = 0, restUntil = 0;
  var wheelAt = 0, wheelDir = 0, wheelPending = false;
  var clock = 0;                     // drives the bobbing; stops while paused
  var collapse = null;               // the swirl back into the middle before a new set comes out

  // Shape, measured from the window in layout(). The paintings go round a ring with M places,
  // looked at a little from above. With more paintings than places, the ring shows M of them at a
  // time and the others take their turn at the back, where one fades out as the next fades in.
  var base = 200, M = 1, R = 0, dTheta = 1, stepPx = 200, cosT = 1, sinT = 0;

  for (i = 0; i < items.length; i++) cards.push(makeCard(items[i]));

  function makeCard(it) {
    var el = document.createElement('button');
    el.type = 'button';
    el.className = 'g-card' + (it.paper ? ' g-paper' : '');
    el.setAttribute('aria-label', it.title + ', ' + it.meta);
    el.hidden = true;
    var im = document.createElement('img');
    im.alt = '';
    im.decoding = 'async';
    im.draggable = false;
    im.addEventListener('load', function () { im.classList.add('is-loaded'); });
    var shade = document.createElement('span');
    shade.className = 'g-shade';
    el.appendChild(im);
    el.appendChild(shade);
    stage.appendChild(el);

    var c = {
      it: it, el: el, img: im, shade: shade,
      k: 0, on: false,
      hover: 0, hoverTo: 0,
      aStart: null, aDur: 1,         // the swirl out of the middle (appear goes 0 to 1)
      ph1: Math.random() * 6.283, ph2: Math.random() * 6.283,
      z: 0, zi: -1, op: -1, sh: -1, pe: ''
    };

    el.addEventListener('click', function (e) {
      if (now() < suppressClick) { e.preventDefault(); return; }
      openViewer(list.indexOf(it), el);
    });
    el.addEventListener('pointerenter', function (e) {
      if (e.pointerType !== 'mouse' || drag) return;
      c.hoverTo = 1;
      el.classList.add('is-hover');
      kick();
    });
    el.addEventListener('pointerleave', function () {
      if (!c.hoverTo) return;
      c.hoverTo = 0;
      el.classList.remove('is-hover');
      kick();
    });
    // Tabbing to a painting turns it to the front (a click opens it instead).
    el.addEventListener('focus', function () {
      if (muteFocus || now() - lastPointerDown < 600 || !c.on || view !== 'orbit') return;
      var from = mode === 'seek' ? target : Math.round(s);
      seek(from + wrap(c.k - from, N));
      interacted();
      kick();
    });
    return c;
  }

  function cardOf(it) {
    for (var i = 0; i < cards.length; i++) if (cards[i].it === it) return cards[i];
    return null;
  }

  function layout() {
    var W = window.innerWidth, H = window.innerHeight;
    var bar = document.querySelector('.g-bar');
    var top = bar ? bar.getBoundingClientRect().bottom : 64;
    var bottom = W < 760 ? 96 : 104;                  // room for the caption
    // A painting's size (the square root of its area). On a phone the one in front fills about
    // half the width and its neighbours peek in from the sides.
    base = clamp(Math.min(H * 0.27, W < 600 ? W * 0.48 : 80 + W * 0.115), 100, 260);
    if (N === 1) base = Math.min(base * 1.35, H * 0.36);
    M = Math.max(1, Math.min(N, W >= 1200 ? 14 : W >= 900 ? 12 : W >= 600 ? 10 : 8));
    dTheta = 2 * Math.PI / M;
    R = N < 2 ? 0 : Math.max(M * base * 1.42 / (2 * Math.PI), base * 0.95);
    stepPx = N > 1 ? Math.max(70, R * dTheta * 0.85) : 200;
    var tilt = W < H * 0.8 ? 0.42 : 0.3;              // look down on it more on a tall screen
    cosT = Math.cos(tilt);
    sinT = Math.sin(tilt);
    // Put the ring's middle where the whole ring, from the small paintings at the back to the
    // big one in front, sits centred between the bar and the caption.
    var persp = Math.max(900, W, H);
    var front = R * sinT + base * 0.62;               // bottom edge of the one in front
    var back = (R * sinT + base * 0.4) * persp / (persp + 2 * R * cosT);   // top edge of the back ones
    var cy = (top + H - bottom) / 2 - (front - back) / 2;
    stage.style.perspective = persp + 'px';
    stage.style.perspectiveOrigin = '50% ' + n2(cy) + 'px';
    stage.style.setProperty('--cy', n2(cy) + 'px');

    for (var j = 0; j < active.length; j++) {
      var c = active[j], it = c.it, asp = it.w / it.h;
      var w = base * Math.sqrt(asp), h = base / Math.sqrt(asp);
      if (h > base * 1.25) { h = base * 1.25; w = h * asp; }
      if (w > base * 1.6) { w = base * 1.6; h = w / asp; }
      var pad = it.paper ? Math.max(3, Math.round(base * 0.022)) : 0;
      var st = c.el.style;
      st.width = n2(w + 2 * pad) + 'px';
      st.height = n2(h + 2 * pad) + 'px';
      st.marginLeft = n2(-w / 2 - pad) + 'px';
      st.marginTop = n2(-h / 2 - pad) + 'px';
      st.padding = pad + 'px';
    }
  }

  // Swap in a new set of paintings. With intro, they swirl out of the middle one after another,
  // the one in front first.
  function applySet(newList, intro) {
    var t = now(), j;
    for (j = 0; j < cards.length; j++) cards[j].on = false;
    active = [];
    for (j = 0; j < newList.length; j++) {
      var c = cardOf(newList[j]);
      if (!c) continue;
      c.k = active.length;
      c.on = true;
      active.push(c);
    }
    N = active.length;
    s = target = v = 0;
    mode = 'rest';
    restUntil = t + (intro ? 2200 : 600);
    for (j = 0; j < cards.length; j++) {
      c = cards[j];
      c.el.hidden = !c.on;
      c.zi = c.op = c.sh = -1;
      c.hover = c.hoverTo = 0;
      c.el.classList.remove('is-hover');
    }
    layout();
    // load (and swirl in) from the front outwards
    var byNear = active.slice().sort(function (p, q) { return Math.abs(wrap(p.k, N)) - Math.abs(wrap(q.k, N)); });
    for (j = 0; j < byNear.length; j++) {
      c = byNear[j];
      if (!c.img.getAttribute('src')) c.img.src = c.it.thumb;
      if (intro && !reduce) { c.aStart = t + 60 + j * 55; c.aDur = 1500; }
      else c.aStart = null;
    }
    shownIdx = -1;
    updateCaption(true);
    kick();
  }

  function appearOf(c, t) {
    if (c.aStart === null) return 1;
    var k = (t - c.aStart) / c.aDur;
    if (k >= 1) { c.aStart = null; return 1; }
    return k <= 0 ? 0 : easeOut(k);
  }

  // ---------- Motion ----------
  function seek(t) { target = t; mode = 'seek'; }

  function autoSpeed() {
    if (reduce || paused || N < 2 || viewerOpen || drag) return 0;
    for (var j = 0; j < active.length; j++) if (active[j].hoverTo) return 0;   // hold still under the mouse
    var k = Math.sin(Math.PI * s);
    return 0.3 * (0.38 + 0.62 * k * k);              // lingers a little as each painting passes the front
  }

  function move(dt, t) {
    switch (mode) {
      case 'rest':
        if (t > restUntil && !reduce && !paused) mode = 'auto';
        return false;
      case 'auto':
        v += (autoSpeed() - v) * (1 - Math.exp(-dt * 2.2));
        s += v * dt;
        return Math.abs(v) > 0.0005 || autoSpeed() > 0;
      case 'drag':
        return true;
      case 'coast':                                   // after a fling: slow down, then settle on a painting
        v *= Math.exp(-dt * 2.4);
        s += v * dt;
        if (Math.abs(v) < 0.8) seek(Math.round(s + v * 0.3));
        return true;
      case 'seek':
        if (wheelPending && t - wheelAt > 160) {      // the wheel stopped: settle in the way it was going
          wheelPending = false;
          target = Math.round(target + wheelDir * 0.3);
        }
        if (reduce && !wheelPending) { s = target; v = 0; }
        else {
          var k = 9, acc = k * k * (target - s) - 2 * k * v;    // a spring with no overshoot
          v += acc * dt;
          s += v * dt;
        }
        if (!wheelPending && Math.abs(target - s) < 0.002 && Math.abs(v) < 0.02) {
          s = target;
          v = 0;
          mode = 'rest';
          restUntil = t + 3500;
        }
        return true;
    }
    return false;
  }

  // ---------- Drawing ----------
  var order = [];

  function render(t, dt) {
    var g = 1;                                        // the set swirling back in before a filter change
    if (collapse) {
      var k = clamp((t - collapse.start) / collapse.dur, 0, 1);
      if (k >= 1) {
        var next = collapse.next;
        collapse = null;
        applySet(next, true);
      } else g = 1 - easeIn(k);
    }
    var busy = !!collapse;
    order.length = 0;
    var ease = 1 - Math.exp(-dt * 10);

    for (var j = 0; j < active.length; j++) {
      var c = active[j];
      var a = appearOf(c, t) * g;
      if (c.aStart !== null) busy = true;
      if (Math.abs(c.hoverTo - c.hover) > 0.002) { c.hover += (c.hoverTo - c.hover) * ease; busy = true; }
      else c.hover = c.hoverTo;
      var hv = c.hover;

      var d = N > 1 ? wrap(c.k - s, N) : 0;           // places from the front: + is still to come
      // with more paintings than places, the ones more than half a ring away wait their turn
      var win = N > M ? smooth(clamp(M / 2 - Math.abs(d), 0, 1)) : 1;
      var focus = N > 1 ? smooth(clamp(1 - Math.abs(d), 0, 1)) * a : 0;   // the one passing the front
      var swirl = 1 - a;
      var ang = d * dTheta - swirl * 2.6 * Math.PI;   // 0 is straight in front
      var r = R * (0.08 + 0.92 * a);
      var bob = reduce ? 0 : Math.sin(clock * 0.85 + c.ph1) * base * 0.04;
      var x = r * Math.sin(ang);
      var zc = r * Math.cos(ang);                     // + toward the viewer
      var y2 = bob * cosT + zc * sinT;                // seen from a little above
      var z2 = zc * cosT - bob * sinT - R + (hv * 0.28 + focus * 0.22 - swirl * 5) * base;
      var yaw = 34 * Math.sin(ang) * (1 - 0.85 * hv); // turned with the ring; a hovered one faces you
      var roll = reduce ? 0 : Math.sin(clock * 0.6 + c.ph2) * 1.4 * (1 - hv);
      var sc = (0.3 + 0.7 * a) * (1 + 0.05 * hv + 0.08 * focus);
      var fog = R > 0 ? clamp((R - zc) / (2 * R), 0, 1) : 0;
      var shade = n2(0.78 * Math.pow(fog, 1.2) * (1 - hv));
      var op = n2(win * clamp(a * 2, 0, 1));

      var st = c.el.style;
      st.transform = 'translate3d(' + n2(x) + 'px,' + n2(y2) + 'px,' + n2(z2) + 'px) rotateY(' + n2(yaw) +
        'deg) rotateZ(' + n2(roll) + 'deg) scale(' + Math.round(sc * 1000) / 1000 + ')';
      if (op !== c.op) {
        c.op = op;
        st.opacity = op;
        st.visibility = op > 0 ? '' : 'hidden';
      }
      var pe = op < 0.2 ? 'none' : '';
      if (pe !== c.pe) { c.pe = pe; st.pointerEvents = pe; }
      if (shade !== c.sh) { c.sh = shade; c.shade.style.opacity = shade; }
      c.z = z2;
      order.push(c);
    }

    // nearer paintings in front of farther ones
    order.sort(function (p, q) { return p.z - q.z; });
    for (j = 0; j < order.length; j++) {
      if (order[j].zi !== j + 1) { order[j].zi = j + 1; order[j].el.style.zIndex = j + 1; }
    }
    updateCaption(false);
    return busy;
  }

  // ---------- Caption: the painting in front ----------
  var shownIdx = -1, capTimer = 0;
  function updateCaption(instant) {
    if (!N) return;
    var idx = mod(Math.round(mode === 'seek' ? target : s), N);
    if (idx === shownIdx) return;
    shownIdx = idx;
    var it = active[idx].it;
    var put = function () {
      nowMeta.textContent = it.meta + ' \u00b7 ' + two(idx + 1) + ' / ' + two(N);
      nowTitle.textContent = it.title;
      nowBox.classList.remove('is-changing');
    };
    clearTimeout(capTimer);
    if (instant || reduce) { put(); return; }
    nowBox.classList.add('is-changing');
    capTimer = setTimeout(put, 200);
  }

  // ---------- Hint: goes once the visitor has turned the ring ----------
  var hintTimer = setTimeout(function () { interacted(); }, 12000);
  function interacted() {
    if (!hint || hint.classList.contains('is-gone')) return;
    hint.classList.add('is-gone');
    clearTimeout(hintTimer);
  }

  // ---------- Dragging ----------
  var drag = null, suppressClick = 0;

  orbitEl.addEventListener('pointerdown', function (e) {
    if (drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, s0: s, moved: false, trail: [] };
  });

  // The rest of a drag is followed on the window, so it ends wherever the pointer is let go.
  window.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved) {
      if (Math.abs(dx) + Math.abs(dy) < 7) return;
      // it is a drag, not a click: take over from here
      drag.moved = true;
      drag.x = e.clientX;
      drag.y = e.clientY;
      drag.s0 = s;
      mode = 'drag';
      v = 0;
      wheelPending = false;
      try { orbitEl.setPointerCapture(e.pointerId); } catch (err) {}
      orbitEl.classList.add('is-dragging');
      for (var j = 0; j < active.length; j++) {
        active[j].hoverTo = 0;
        active[j].el.classList.remove('is-hover');
      }
      interacted();
      kick();
      return;
    }
    s = drag.s0 - (dx + dy * 0.75) / stepPx;       // the paintings follow the finger
    drag.trail.push([now(), e.clientX, e.clientY]);
    if (drag.trail.length > 12) drag.trail.shift();
  });

  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var d = drag;
    drag = null;
    orbitEl.classList.remove('is-dragging');
    if (!d.moved) return;
    suppressClick = now() + 400;
    // fling with the speed of the last tenth of a second
    v = 0;
    var tr = d.trail;
    if (e.type === 'pointerup' && tr.length > 1) {
      var last = tr[tr.length - 1], first = last;
      for (var j = tr.length - 1; j >= 0 && last[0] - tr[j][0] <= 100; j--) first = tr[j];
      var span = (last[0] - first[0]) / 1000;
      if (span > 0.012 && now() - last[0] < 120) {
        v = clamp(-((last[1] - first[1]) + (last[2] - first[2]) * 0.75) / span / stepPx, -9, 9);
      }
    }
    mode = 'coast';
    kick();
  }
  // (not lostpointercapture: taking the capture from a touch's implicit one fires that too)
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  // ---------- Wheel and keys ----------
  orbitEl.addEventListener('wheel', function (e) {
    if (e.ctrlKey) return;                            // pinch zoom
    e.preventDefault();
    var dd = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (e.deltaMode === 1) dd *= 32;
    else if (e.deltaMode === 2) dd *= 400;
    if (!dd || N < 2) return;
    if (mode !== 'seek') target = s;
    target += clamp(dd, -240, 240) / 260;
    mode = 'seek';
    wheelDir = dd > 0 ? 1 : -1;
    wheelAt = now();
    wheelPending = true;
    interacted();
    kick();
  }, { passive: false });

  document.addEventListener('keydown', function (e) {
    if (view !== 'orbit' || viewerOpen || e.altKey || e.ctrlKey || e.metaKey || N < 2) return;
    var step = 0;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') step = 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') step = -1;
    if (!step) return;
    e.preventDefault();
    var from = mode === 'seek' ? target : Math.round(s);
    seek(from + step);
    interacted();
    // if a painting has the focus, it moves along with the one in front
    var f = document.activeElement;
    if (f && f.classList && f.classList.contains('g-card')) {
      var c = active[mod(from + step, N)];
      muteFocus = true;
      if (c) c.el.focus({ preventScroll: true });
      muteFocus = false;
    }
    kick();
  });

  if (pauseBtn) {
    pauseBtn.addEventListener('click', function () {
      paused = !paused;
      pauseBtn.setAttribute('aria-pressed', paused ? 'true' : 'false');
      var label = paused ? 'Resume the motion' : 'Pause the motion';
      pauseBtn.setAttribute('aria-label', label);
      pauseBtn.title = label;
      if (!paused && mode === 'rest') restUntil = 0;
      kick();
    });
  }

  // Turn the ring so this painting is in front, at once (used while the viewer covers it).
  function turnTo(it) {
    var c = cardOf(it);
    if (!c || !c.on || N < 1) return;
    var from = Math.round(s);
    s = target = from + wrap(c.k - from, N);
    v = 0;
    mode = 'rest';
    restUntil = now() + 3500;
  }

  // =====================================================================
  // Dust drifting up through the light
  // =====================================================================
  var dust = (function () {
    var cv = document.getElementById('dust');
    if (!cv || !cv.getContext) return null;
    var ctx = cv.getContext('2d'), W = 0, H = 0, dpr = 1, motes = [], glows = [];
    // one soft round blob, drawn at many sizes for the out-of-focus specks
    var blob = document.createElement('canvas');
    blob.width = blob.height = 64;
    var b = blob.getContext('2d'), gr = b.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,226,186,1)');
    gr.addColorStop(1, 'rgba(255,226,186,0)');
    b.fillStyle = gr;
    b.fillRect(0, 0, 64, 64);

    function mote(anywhere) {
      return {
        x: Math.random() * W, y: anywhere ? Math.random() * H : H + 8,
        r: 0.5 + Math.random() * 1.3, vy: 5 + Math.random() * 15, sway: 5 + Math.random() * 12,
        f: 0.2 + Math.random() * 0.5, ph: Math.random() * 6.283, a: 0.12 + Math.random() * 0.45, tw: 0.5 + Math.random() * 1.5
      };
    }
    function glow() {
      return {
        x: Math.random() * W, y: Math.random() * H, r: 30 + Math.random() * 70,
        vx: (Math.random() - 0.5) * 8, vy: -2 - Math.random() * 5, a: 0.025 + Math.random() * 0.045
      };
    }
    function resize() {
      W = window.innerWidth;
      H = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      var n = Math.round(clamp(W * H / 15000, 30, 110));
      while (motes.length < n) motes.push(mote(true));
      motes.length = n;
      while (glows.length < 7) glows.push(glow());
      draw(0);
    }
    function draw(dt) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      var j, m;
      for (j = 0; j < glows.length; j++) {
        m = glows[j];
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.y < -m.r) { m.y = H + m.r; m.x = Math.random() * W; }
        if (m.x < -m.r) m.x = W + m.r; else if (m.x > W + m.r) m.x = -m.r;
        ctx.globalAlpha = m.a;
        ctx.drawImage(blob, m.x - m.r, m.y - m.r, m.r * 2, m.r * 2);
      }
      ctx.fillStyle = '#ffe8c8';
      for (j = 0; j < motes.length; j++) {
        m = motes[j];
        m.y -= m.vy * dt;
        m.x += Math.cos(clock * m.f + m.ph) * m.sway * dt;
        if (m.y < -8) { motes[j] = m = mote(false); }
        if (m.x < -8) m.x = W + 8; else if (m.x > W + 8) m.x = -8;
        ctx.globalAlpha = m.a * (0.55 + 0.45 * Math.sin(clock * m.tw + m.ph));
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, 6.2832);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    return { resize: resize, draw: draw };
  })();

  // =====================================================================
  // One loop for everything that moves; it stops when nothing does
  // =====================================================================
  var running = false, last = 0;
  function kick() {
    if (running) return;
    running = true;
    last = now();
    requestAnimationFrame(frame);
  }
  function frame(t) {
    var dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
    last = t;
    var drift = !paused && !reduce && !viewerOpen;
    if (drift) clock += dt;
    var busy = false;
    if (view === 'orbit' && !viewerOpen) {
      busy = move(dt, t);
      busy = render(t, dt) || busy || drift;
      if (mode !== 'drag' && N && Math.abs(s) > N) {   // keep s small; only s mod N matters
        var shift = Math.floor(s / N) * N;
        s -= shift;
        target -= shift;
      }
    }
    // the dust only drifts behind the ring, where the pause button is; the wall hides it (it would
    // look like specks on the screen as the paintings scroll past)
    if (dust && drift && view === 'orbit') { dust.draw(dt); busy = true; }
    if (busy) requestAnimationFrame(frame);
    else running = false;
  }

  // =====================================================================
  // Filters and the two layouts
  // =====================================================================
  var chips = document.querySelectorAll('.g-chip');
  var viewBtns = document.querySelectorAll('.g-view');

  for (i = 0; i < chips.length; i++) {
    var f = chips[i].getAttribute('data-filter'), count = 0;
    for (var j = 0; j < items.length; j++) if (f === 'all' || items[j].series === f) count++;
    var cnt = chips[i].querySelector('.g-count');
    if (cnt) cnt.textContent = count;
    if (!count) chips[i].hidden = true;
    chips[i].addEventListener('click', function () { setFilter(this.getAttribute('data-filter')); });
  }
  for (i = 0; i < viewBtns.length; i++) {
    viewBtns[i].addEventListener('click', function () { setView(this.getAttribute('data-view')); });
  }

  function setFilter(f) {
    if (f === filter) return;
    filter = f;
    list = [];
    for (var i = 0; i < items.length; i++) {
      var on = f === 'all' || items[i].series === f;
      items[i].li.hidden = !on;
      if (on) list.push(items[i]);
    }
    for (i = 0; i < chips.length; i++) {
      chips[i].setAttribute('aria-pressed', chips[i].getAttribute('data-filter') === f ? 'true' : 'false');
    }
    if (view === 'orbit') {
      if (reduce || !N) applySet(list, false);
      else if (collapse) collapse.next = list;
      else collapse = { start: now(), dur: 480, next: list };
      kick();
    } else {
      revealWall();
    }
  }

  function setView(vw) {
    if (vw === view) return;
    view = vw;
    root.classList.toggle('g-orbit-view', vw === 'orbit');
    root.classList.toggle('g-wall-view', vw === 'wall');
    for (var i = 0; i < viewBtns.length; i++) {
      viewBtns[i].setAttribute('aria-pressed', viewBtns[i].getAttribute('data-view') === vw ? 'true' : 'false');
    }
    orbitEl.hidden = vw !== 'orbit';
    if (hud) hud.hidden = vw !== 'orbit';
    if (vw === 'orbit') {
      collapse = null;
      applySet(list, true);                          // swirl out of the middle every time
    } else {
      window.scrollTo(0, 0);
      revealWall();
    }
    try { history.replaceState(null, '', vw === 'wall' ? '#wall' : location.pathname + location.search); } catch (e) {}
    kick();
  }

  function revealWall() {
    if (reduce) return;
    var n = 0;
    for (var i = 0; i < items.length; i++) {
      if (!items[i].li.hidden) items[i].li.style.setProperty('--n', Math.min(n++, 14));
    }
    wall.classList.remove('is-revealing');
    void wall.offsetWidth;                            // restart the animation
    wall.classList.add('is-revealing');
  }

  // The wall's links open the viewer instead of the bare image.
  wall.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('.g-item a');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    for (var i = 0; i < list.length; i++) {
      if (list[i].link === a) {
        if (openViewer(i, a)) e.preventDefault();
        return;
      }
    }
  });

  // =====================================================================
  // The viewer
  // =====================================================================
  var fig = document.getElementById('lb-fig');
  var lbThumb = fig.querySelector('.g-lb-thumb');
  var lbFull = fig.querySelector('.g-lb-full');
  var lbMeta = document.getElementById('lb-meta');
  var lbTitle = document.getElementById('lb-title');
  var vIdx = 0, closing = false, stepTimer = 0, closeTimer = 0, box = null;

  lbFull.addEventListener('load', function () { lbFull.classList.add('is-loaded'); });

  // Where the painting goes: as large as fits, but a small picture at most 1.6x its own size.
  function fitBox(it) {
    var W = window.innerWidth, H = window.innerHeight, narrow = W < 760;
    var padX = narrow ? 12 : 92, top = narrow ? 64 : 70, bottom = narrow ? 128 : 116;
    var pad = it.paper ? 12 : 0;
    var maxW = W - 2 * padX - pad, maxH = H - top - bottom - pad;
    var k = Math.min(maxW / it.w, maxH / it.h);
    if (it.fullW) k = Math.min(k, 1.6 * it.fullW / it.w);
    var w = it.w * k + pad, h = it.h * k + pad;
    return { x: (W - w) / 2, y: top + (maxH + pad - h) / 2, w: w, h: h };
  }

  function show(it) {
    box = fitBox(it);
    var st = fig.style;
    st.left = n2(box.x) + 'px';
    st.top = n2(box.y) + 'px';
    st.width = n2(box.w) + 'px';
    st.height = n2(box.h) + 'px';
    fig.classList.toggle('g-paper', it.paper);
    if (lbFull.getAttribute('src') !== it.full) {
      lbFull.style.transition = 'none';               // hide the last one at once, not fading
      lbFull.classList.remove('is-loaded');
      void lbFull.offsetWidth;
      lbFull.style.transition = '';
      lbThumb.src = it.thumb;                         // already loaded: shows at once
      lbFull.src = it.full;
      if (lbFull.complete && lbFull.naturalWidth) lbFull.classList.add('is-loaded');
    }
    lbFull.alt = it.title;
    lbMeta.textContent = it.meta + ' \u00b7 ' + (vIdx + 1) + ' / ' + list.length;
    lbTitle.textContent = it.title;
    viewer.classList.toggle('is-single', list.length < 2);
    // fetch the neighbours too, so stepping is instant
    if (list.length > 1) {
      new Image().src = list[mod(vIdx + 1, list.length)].full;
      new Image().src = list[mod(vIdx - 1, list.length)].full;
    }
  }

  // The transform that puts the figure over rect r (a painting on the page).
  function over(r) {
    return 'translate(' + n2(r.left - box.x) + 'px,' + n2(r.top - box.y) + 'px) scale(' +
      Math.round(r.width / box.w * 10000) / 10000 + ',' + Math.round(r.height / box.h * 10000) / 10000 + ')';
  }

  function openViewer(idx, fromEl) {
    if (idx < 0 || typeof viewer.showModal !== 'function') return false;
    clearTimeout(closeTimer);
    clearTimeout(stepTimer);
    vIdx = idx;
    var it = list[vIdx];
    var from = fromEl && !reduce ? fromEl.getBoundingClientRect() : null;
    if (!viewer.open) viewer.showModal();
    viewerOpen = true;
    closing = false;
    show(it);
    var st = fig.style;
    st.transition = 'none';
    st.opacity = '1';
    if (from && from.width > 2) {
      st.transform = over(from);                      // start on top of the painting that was clicked
    } else {
      st.transform = 'scale(0.96)';
      st.opacity = '0';
    }
    void fig.offsetWidth;
    viewer.classList.add('is-open');
    st.transition = reduce ? 'none' : 'transform .62s cubic-bezier(.2,.75,.2,1), opacity .3s ease';
    st.transform = 'none';
    st.opacity = '1';
    // behind the viewer the ring turns to this painting, so closing flies it back to the front
    if (view === 'orbit') turnTo(it);
    return true;
  }

  function step(dir) {
    if (list.length < 2 || closing) return;
    vIdx = mod(vIdx + dir, list.length);
    var it = list[vIdx];
    if (view === 'orbit') turnTo(it);
    if (reduce) { show(it); return; }
    var st = fig.style;
    clearTimeout(stepTimer);
    st.transition = 'transform .16s ease-in, opacity .16s ease-in';
    st.transform = 'translateX(' + (-dir * 46) + 'px)';
    st.opacity = '0';
    stepTimer = setTimeout(function () {
      show(it);
      st.transition = 'none';
      st.transform = 'translateX(' + (dir * 46) + 'px)';
      void fig.offsetWidth;
      st.transition = 'transform .34s cubic-bezier(.2,.75,.2,1), opacity .3s ease-out';
      st.transform = 'none';
      st.opacity = '1';
    }, 160);
  }

  function closeViewer() {
    if (!viewerOpen || closing) return;
    closing = true;
    clearTimeout(stepTimer);
    viewer.classList.remove('is-open');
    var it = list[vIdx], el = null, r = null;
    if (view === 'orbit') {
      var c = cardOf(it);
      if (c && c.on) {
        el = c.el;
        render(now(), 0);                             // draw the ring as it is now, painting in front
      }
    } else {
      el = it.link;
      var rr = el.getBoundingClientRect();
      if (rr.top < 70 || rr.bottom > window.innerHeight) el.scrollIntoView({ block: 'center' });
    }
    if (el && !reduce) {
      r = el.getBoundingClientRect();
      if (r.width < 2 || r.bottom < 0 || r.top > window.innerHeight) r = null;
    }
    var st = fig.style;
    if (r) {
      st.transition = 'transform .48s cubic-bezier(.4,0,.2,1)';
      st.transform = over(r);
    } else {
      st.transition = reduce ? 'none' : 'opacity .25s ease';
      st.opacity = '0';
    }
    closeTimer = setTimeout(finishClose, reduce ? 0 : r ? 480 : 260);
  }

  function finishClose() {
    // Closing hands the focus back to whatever had it before the viewer opened, and then it goes
    // to the painting last shown (it may not be the one that was opened). Neither turns the ring.
    muteFocus = true;
    viewer.close();
    viewerOpen = false;
    closing = false;
    var st = fig.style;
    st.transition = 'none';
    st.transform = '';
    st.opacity = '';
    var back = view === 'orbit' ? (cardOf(list[vIdx]) || {}).el : list[vIdx].link;
    if (back && back.focus) back.focus({ preventScroll: true });
    muteFocus = false;
    kick();
  }

  viewer.addEventListener('cancel', function (e) { e.preventDefault(); closeViewer(); });   // Escape
  viewer.querySelector('.g-lb-close').addEventListener('click', closeViewer);
  viewer.querySelector('.g-lb-prev').addEventListener('click', function () { step(-1); });
  viewer.querySelector('.g-lb-next').addEventListener('click', function () { step(1); });
  viewer.querySelector('.g-lb-bg').addEventListener('click', closeViewer);
  viewer.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
  });
  // swipe sideways to step, down to close
  var swipe = null;
  viewer.addEventListener('pointerdown', function (e) {
    if (e.target.closest('.g-lb-btn')) return;
    swipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  viewer.addEventListener('pointerup', function (e) {
    if (!swipe || e.pointerId !== swipe.id) return;
    var dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) step(dx < 0 ? 1 : -1);
    else if (dy > 80 && dy > Math.abs(dx) * 1.3) closeViewer();
  });
  viewer.addEventListener('pointercancel', function () { swipe = null; });

  // =====================================================================
  // Start
  // =====================================================================
  var resizeTimer = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      layout();
      if (dust) dust.resize();
      if (viewerOpen && !closing) show(list[vIdx]);
      kick();
    }, 80);
  });

  if (dust) dust.resize();
  setView(reduce || location.hash === '#wall' ? 'wall' : 'orbit');
})();
