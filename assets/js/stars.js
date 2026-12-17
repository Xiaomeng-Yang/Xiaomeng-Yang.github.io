/* Star bursts, just for fun: a click or tap anywhere on the page sends out a few small stars.
   To take it off the page, delete the <script> tag for this file in index.html.
   It stays off for visitors whose system asks for reduced motion. The stars are drawn on one
   canvas that lets every click through, and the animation only runs while stars are showing.
   Other scripts can call window.starBurst(x, y) with viewport coordinates (the kitten does). */
(function () {
  try {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  } catch (e) {}

  var PER_BURST = 9;      // stars in one burst
  var LIFE = 0.85;        // seconds a star lasts, roughly
  var GRAVITY = 320;      // px/s², pulls the stars down a little as they fade
  var DRAG = 3;           // how fast they slow down
  // 'accent' means the page's link colour, which follows the light/dark theme
  var COLORS = ['accent', '#f6b23c', 'accent', '#f47fb4'];

  var canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:45';
  document.body.appendChild(canvas);
  var ctx = canvas.getContext('2d');
  var W = 0, H = 0, dpr = 1;

  function fit() {
    var w = canvas.clientWidth, h = canvas.clientHeight, d = Math.min(window.devicePixelRatio || 1, 2);
    if (w === W && h === H && d === dpr) return;
    W = w; H = h; dpr = d;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }

  var stars = [], running = false, last = 0;

  function burst(x, y) {
    fit();
    var accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#2563eb';
    var turn = Math.random() * Math.PI * 2;
    for (var i = 0; i < PER_BURST; i++) {
      var a = turn + (i / PER_BURST) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      var v = 110 + Math.random() * 150;
      var c = COLORS[i % COLORS.length];
      stars.push({
        x: x, y: y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50,
        r: 3.5 + Math.random() * 3.5,
        rot: Math.random() * Math.PI, spin: (Math.random() - 0.5) * 9,
        age: 0, life: LIFE * (0.75 + Math.random() * 0.5),
        color: c === 'accent' ? accent : c
      });
    }
    if (!running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    }
  }

  // A five-pointed star; the round-joined outline softens its points.
  function drawStar(s, size, alpha) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = ctx.strokeStyle = s.color;
    ctx.lineWidth = size * 0.35;
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var r = i % 2 ? size * 0.45 : size, a = s.rot + i * Math.PI / 5;
      ctx.lineTo(s.x + Math.sin(a) * r, s.y - Math.cos(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineJoin = 'round';
    var slow = Math.exp(-DRAG * dt);
    for (var i = stars.length - 1; i >= 0; i--) {
      var s = stars[i];
      s.age += dt;
      if (s.age >= s.life) { stars.splice(i, 1); continue; }
      s.vx *= slow;
      s.vy = s.vy * slow + GRAVITY * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.spin * dt;
      var k = s.age / s.life;
      var size = s.r * (k < 0.12 ? 0.4 + 5 * k : 1 - 0.5 * (k - 0.12));   // pops in, then shrinks
      drawStar(s, size, k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45);           // fades over the second half
    }
    ctx.globalAlpha = 1;
    if (stars.length) requestAnimationFrame(frame);
    else running = false;
  }

  // A tap or click, not a drag or a scroll: on touch screens a scroll cancels the pointer, so
  // pointerup only arrives for taps; with a mouse, a press that moved (selecting text) is skipped.
  var down = null;
  document.addEventListener('pointerdown', function (e) {
    down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
  }, { passive: true });
  document.addEventListener('pointercancel', function () { down = null; }, { passive: true });
  document.addEventListener('pointerup', function (e) {
    var d = down;
    down = null;
    if (!d || !e.isPrimary) return;
    if (Math.abs(e.clientX - d.x) > 10 || Math.abs(e.clientY - d.y) > 10 || e.timeStamp - d.t > 700) return;
    // Elements that have their own reaction (the kitten and its ball) opt out.
    if (e.target && e.target.closest && e.target.closest('[data-no-stars]')) return;
    burst(e.clientX, e.clientY);
  }, { passive: true });

  window.starBurst = burst;
})();
