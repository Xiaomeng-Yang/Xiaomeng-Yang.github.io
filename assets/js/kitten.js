/* Kitten and yarn ball, just for fun.
   A kitten naps on the bottom edge of the window. Drag and throw the yarn ball, or tap it, and
   the kitten wakes up, chases it, pounces and bats it about until it tires and dozes off again.
   Tap the kitten to pet it.
   To take it off the page, delete the <script> tag for this file in index.html.
   It stays off for visitors whose system asks for reduced motion. The animation only runs
   while something is moving; the sleeping kitten breathes with CSS alone. */
(function () {
  try {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  } catch (e) {}

  // ---------- Look ----------
  var FUR = '#f4a85c', STRIPE = '#dc8a3f', CREAM = '#fde6cb', PINK = '#f49a9a', EYE = '#3b2f2a';
  // The yarn ball takes the page's link colour (--accent), so it follows the light/dark theme.

  // ---------- Feel (pixels and seconds) ----------
  var GRAVITY = 1800;     // pulls the ball down
  var RUN = 330;          // the kitten's top speed
  var POUNCE_GAP = 95;    // it crouches to pounce once the ball is this close to its paws
  var NAP_AFTER = 16;     // seconds of nothing to do before it falls asleep

  // The drawing faces right, in an 80 x 58 box with the ground along the bottom.
  // Each leg turns about its hip, at (x, 44): back far, front far, back near, front near.
  var HIPS = [27, 50, 22, 45];
  var LEG = 16;           // leg length, hip to ground, counting a little that tucks into the body
  var DEG = 180 / Math.PI;

  var catSVG =
    '<svg viewBox="0 0 80 58" aria-hidden="true"><g class="k-breathe"><g class="k-all">' +
      '<title>Pet the kitten</title>' +
      '<g class="k-tail"><path d="M21 40C12 40 7 33 8.5 22" fill="none" stroke="' + FUR + '" stroke-width="5.5" stroke-linecap="round"/></g>' +
      leg(0, STRIPE) + leg(1, STRIPE) +
      '<g class="k-body">' +
        '<ellipse cx="36" cy="40" rx="19" ry="11" fill="' + FUR + '"/>' +
        '<ellipse cx="38" cy="47" rx="12" ry="3.8" fill="' + CREAM + '"/>' +
        '<path d="M27 31.6q.6 2.6-.4 5M33 30.6q.6 2.6-.4 5M39 30.6q.6 2.6-.4 5" fill="none" stroke="' + STRIPE + '" stroke-width="2.4" stroke-linecap="round"/>' +
        '<ellipse cx="51" cy="41" rx="5" ry="6" fill="' + CREAM + '"/>' +
      '</g>' +
      leg(2, FUR) + leg(3, FUR) +
      // the tail it wraps round itself when it sleeps
      '<g class="k-tail2" fill="none" stroke-linecap="round" display="none">' +
        '<path d="M17 52C15 58.5 34 59.5 50 56.5" stroke="' + FUR + '" stroke-width="5.5"/>' +
        '<path d="M17.6 49.6C17 55.6 34 56.7 49.4 53.8" stroke="' + STRIPE + '" stroke-width="1.1"/>' +
      '</g>' +
      '<g class="k-head">' +
        '<path d="M47 23 47.5 9.5 57 16.5ZM60 16 69 9.5 69.5 22.5Z" fill="' + FUR + '" stroke="' + FUR + '" stroke-width="2" stroke-linejoin="round"/>' +
        '<path d="M49.2 19.8 49.5 13 54.6 16.6ZM62 16.8 67.4 13 67.6 20Z" fill="' + PINK + '"/>' +
        '<ellipse cx="58" cy="29.5" rx="13.5" ry="12" fill="' + FUR + '"/>' +
        '<path d="M55 18.6v3M58.5 18v3.2M62 18.6v3" stroke="' + STRIPE + '" stroke-width="1.8" stroke-linecap="round"/>' +
        '<ellipse cx="61.5" cy="34.6" rx="6.4" ry="4.2" fill="' + CREAM + '"/>' +
        '<ellipse cx="52.6" cy="33.4" rx="2.4" ry="1.5" fill="' + PINK + '" opacity=".55"/>' +
        '<ellipse cx="69.8" cy="33.4" rx="1.8" ry="1.4" fill="' + PINK + '" opacity=".55"/>' +
        '<g class="k-eyes">' +
          '<ellipse cx="56" cy="28.6" rx="1.9" ry="2.4" fill="' + EYE + '"/><ellipse cx="66" cy="28.6" rx="1.9" ry="2.4" fill="' + EYE + '"/>' +
          '<circle cx="56.7" cy="27.7" r=".7" fill="#fff"/><circle cx="66.7" cy="27.7" r=".7" fill="#fff"/>' +
        '</g>' +
        '<path class="k-shut" d="M54 28.6q2 1.7 4 0M64 28.6q2 1.7 4 0" fill="none" stroke="' + EYE + '" stroke-width="1.2" stroke-linecap="round" display="none"/>' +
        '<path d="M60.3 32.2h2.4l-1.2 1.4z" fill="' + PINK + '" stroke="' + PINK + '" stroke-width=".6" stroke-linejoin="round"/>' +
        '<path d="M61.5 33.6v.9m-1.9.3q.95 1 1.9 0q.95 1 1.9 0" fill="none" stroke="' + EYE + '" stroke-width=".7" stroke-linecap="round"/>' +
        '<path d="M67.6 34.2 75 32.6M67.6 35.8 75 36.6" stroke="' + STRIPE + '" stroke-width=".6" stroke-linecap="round"/>' +
      '</g>' +
    '</g></g></svg>';

  function leg(i, color) {
    return '<g class="k-leg"><rect x="' + (HIPS[i] - 3) + '" y="' + (58 - LEG) + '" width="6" height="' + LEG + '" rx="3" fill="' + color + '"/></g>';
  }

  var yarnSVG =
    '<svg viewBox="-17 -17 34 34" aria-hidden="true">' +
      '<circle class="k-yarn" r="10"/>' +
      '<g fill="none" stroke="#000" stroke-opacity=".2" stroke-width="1.2" stroke-linecap="round">' +
        '<path d="M-9.4-3.5C-4-6.6 4-6.4 9.4-2.6M-9.9 1.2C-4-2.2 4-2 9.8 2M-8.2 5.7C-3.5 3 3.5 3.2 8.4 5.8"/>' +
        '<path d="M-3.8-9.2C-7-3-6.4 3.8-2.6 9.6M3.4-9.4C.6-4 .8 4 4.2 9"/>' +
      '</g>' +
    '</svg>';

  var css =
    '.kitty{position:fixed;left:0;right:0;bottom:0;height:0;z-index:30;pointer-events:none;' +
      '-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}' +
    '.kitty-cat,.kitty-ball{position:absolute;left:0;bottom:0;will-change:transform}' +
    '.kitty-cat svg,.kitty-ball svg{display:block;width:100%;height:100%;overflow:visible}' +
    // only the painted cat takes clicks, not the empty corners of its box
    '.kitty-cat svg{pointer-events:none}' +
    '.kitty-cat .k-all{pointer-events:visiblePainted;cursor:pointer}' +
    '.kitty-ball{border-radius:50%;pointer-events:auto;cursor:grab;touch-action:none}' +
    '.kitty-ball:active{cursor:grabbing}' +
    '.kitty-ball .k-yarn{fill:var(--accent)}' +
    '.kitty-cat.asleep .k-breathe{transform-origin:36px 58px;animation:kitty-breathe 2.8s ease-in-out infinite}' +
    '.kitty-pop,.kitty-z{position:absolute;bottom:0;font-weight:700;line-height:1;pointer-events:none}' +
    '.kitty-pop{animation:kitty-pop .9s ease-out forwards}' +
    '.kitty-z{color:var(--muted);opacity:0;animation:kitty-z 3s ease-out infinite}' +
    '@keyframes kitty-breathe{50%{transform:scale(1.015,1.04)}}' +
    '@keyframes kitty-pop{0%{opacity:0;transform:translateY(4px) scale(.5)}25%{opacity:1;transform:translateY(-6px) scale(1.15)}' +
      '100%{opacity:0;transform:translateY(-26px)}}' +
    '@keyframes kitty-z{0%{opacity:0;transform:translate(0,0) scale(.6)}20%{opacity:.85}' +
      '100%{opacity:0;transform:translate(var(--zx),-30px) scale(1.2)}}' +
    '@media print{.kitty{display:none}}';

  var style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  var root = document.createElement('div');
  root.className = 'kitty';
  root.setAttribute('aria-hidden', 'true');
  root.setAttribute('data-no-stars', '');   // stars.js leaves clicks here alone
  // The ball comes first so the kitten is drawn over it.
  root.innerHTML = '<div class="kitty-ball" title="Throw the yarn ball">' + yarnSVG + '</div><div class="kitty-cat">' + catSVG + '</div>';
  document.body.appendChild(root);

  var catEl = root.querySelector('.kitty-cat'), ballEl = root.querySelector('.kitty-ball');
  var part = {
    all: catEl.querySelector('.k-all'), body: catEl.querySelector('.k-body'), head: catEl.querySelector('.k-head'),
    tail: catEl.querySelector('.k-tail'), tail2: catEl.querySelector('.k-tail2'),
    eyes: catEl.querySelector('.k-eyes'), shut: catEl.querySelector('.k-shut'),
    legs: catEl.querySelectorAll('.k-leg'), legRects: catEl.querySelectorAll('.k-leg rect')
  };

  // ---------- Sizes, measured from the window ----------
  var W, FLOOR, S, K, CW, R, HIT, PAW;
  function measure() {
    W = root.clientWidth || document.documentElement.clientWidth;
    FLOOR = root.getBoundingClientRect().bottom;   // the ground line, in viewport coordinates
    S = W < 640 ? 0.8 : 1;                         // a smaller kitten on phones
    CW = 72 * S;                                   // the kitten's width
    K = CW / 80;                                   // pixels per unit of the drawing
    R = 10 * S;                                    // ball radius
    HIT = 36;                                      // the ball's touch target, bigger than the ball itself
    PAW = 30 * K;                                  // where a held ball sits, ahead of the kitten's middle
    catEl.style.width = CW + 'px';
    catEl.style.height = CW * 58 / 80 + 'px';
    ballEl.style.width = ballEl.style.height = HIT + 'px';
    var half = HIT / 2 / S;                        // the ball is drawn with radius 10, so it comes out R across
    ballEl.firstChild.setAttribute('viewBox', [-half, -half, 2 * half, 2 * half].join(' '));
  }
  // Phones move the bottom of the window as their address bar comes and goes.
  function floor() { return (FLOOR = root.getBoundingClientRect().bottom); }
  measure();

  // ---------- State ----------
  // x is a horizontal centre in px; h is the height above the ground in px.
  var cat = { x: W - 70 * S, dir: -1, h: 0, vx: 0, state: 'idle', t: 0, phase: 0, interest: 0, blink: 3, happy: 0, hop: 0 };
  var ball = { x: W - 130 * S, h: 0, vx: 0, vy: 0, ang: 0, spin: 0, held: false, drag: null };
  // The pose the drawing is in: body and head drop (by, hy), head, tail and whole-body turns
  // (hr, tr, tilt) and the four leg swings (l0..l3), in drawing units and degrees.
  var KEYS = ['by', 'hy', 'hr', 'tr', 'tilt', 'l0', 'l1', 'l2', 'l3'];
  var pose = { by: 7, hy: 7.5, hr: 7, tr: 0, tilt: 0, l0: 0, l1: 0, l2: 0, l3: 0 };
  var clock = 0, zs = [];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sign(v) { return v < 0 ? -1 : 1; }
  function go(state) { cat.state = state; cat.t = 0; }
  function face(dx) { if (dx * cat.dir < -6 * S) cat.dir = -cat.dir; }

  // ---------- Behaviour ----------
  function step(dt) {
    clock += dt;
    cat.t += dt;
    cat.happy = Math.max(0, cat.happy - dt);
    moveBall(dt);

    var dx = ball.x - cat.x;
    var gap = dx * cat.dir - PAW;            // how far the ball is in front of the paws
    var low = ball.h < 20 * S;
    var speed = Math.abs(ball.vx) + Math.abs(ball.vy);
    var want = 0;                            // the speed the kitten would like to move at

    switch (cat.state) {
      case 'stretch':                        // just woken up
        if (cat.t > 1.1) go('idle');
        break;
      case 'idle':
        face(dx);
        if (ball.drag) go('watch');
        else if (cat.interest > 0) go('chase');
        else if (cat.t > NAP_AFTER) sleep();
        break;
      case 'watch':                          // the ball is being dragged about: keep close and look up at it
        face(dx);
        var d = Math.abs(dx);
        want = d > 110 * S ? sign(dx) * 200 : d < 45 * S ? -sign(dx) * 120 : 0;
        if (!ball.drag) go(cat.interest > 0 ? 'chase' : 'idle');
        break;
      case 'chase':
        if (ball.drag) { go('watch'); break; }
        if (cat.t > 7) { cat.interest = 0; go('idle'); break; }   // can't get it: give up
        face(dx);
        gap = dx * cat.dir - PAW;
        // run for the spot behind the ball, a little ahead of where it is heading
        want = clamp((ball.x + ball.vx * 0.2 - cat.dir * PAW - cat.x) * 4, -RUN, RUN);
        if (low && gap > 12 * S && gap < POUNCE_GAP * S && speed < 600) {
          cat.crouchFor = 0.3 + Math.random() * 0.45;
          go('crouch');
        } else if (low && Math.abs(gap) <= 12 * S && speed < 160) grab();
        break;
      case 'crouch':                         // wiggle, then pounce
        face(dx);
        gap = dx * cat.dir - PAW;
        if (ball.drag) go('watch');
        else if (gap < -10 * S || gap > POUNCE_GAP * 1.6 * S || ball.h > 60 * S) go('chase');
        else if (cat.t > cat.crouchFor) pounce();
        break;
      case 'pounce':
        var k = Math.min(1, cat.t / cat.jumpT);
        cat.x = cat.jx0 + (cat.jx1 - cat.jx0) * k;
        cat.h = 4 * cat.jumpH * k * (1 - k);
        if (k >= 1) {
          cat.h = 0;
          gap = (ball.x - cat.x) * cat.dir - PAW;
          if (!ball.drag && Math.abs(gap) < 26 * S && ball.h < 24 * S) grab();
          else go('chase');
        }
        break;
      case 'hold':                           // the ball is under its paws
        if (cat.t > cat.holdFor) {
          if (cat.interest > 0) bat();
          else { ball.held = false; go('idle'); }
        }
        break;
      case 'bat':
        if (cat.t > 0.4) go(cat.interest > 0 ? 'chase' : 'idle');
        break;
    }

    if (cat.state !== 'pounce') {
      cat.vx += (want - cat.vx) * (1 - Math.exp(-dt * 8));
      if (Math.abs(cat.vx) < 1) cat.vx = 0;
      cat.x += cat.vx * dt;
    }
    cat.x = clamp(cat.x, CW / 2, W - CW / 2);
    cat.phase += Math.abs(cat.vx) * dt / (56 * S) * Math.PI * 2;
    if (cat.hop > 0) {                       // the little hop when it is petted
      cat.hop = Math.max(0, cat.hop - dt);
      if (cat.state !== 'pounce') cat.h = Math.sin(cat.hop / 0.32 * Math.PI) * 7 * S;
    }
  }

  function pounce() {
    var ahead = ball.x + ball.vx * 0.3;      // where the ball will be when it lands
    var dist = clamp((ahead - cat.dir * PAW - cat.x) * cat.dir, 8 * S, 150 * S);
    cat.jx0 = cat.x;
    cat.jx1 = cat.x + cat.dir * dist;
    cat.jumpT = 0.3 + dist / (900 * S);
    cat.jumpH = 10 * S + dist * 0.2;
    cat.vx = 0;
    go('pounce');
  }

  function grab() {
    go('hold');
    ball.held = true;
    cat.interest--;
    cat.holdFor = cat.interest > 0 ? 0.8 + Math.random() * 0.6 : 1.8;
    cat.happy = 0.7;                         // squeezes its eyes shut with joy for a moment
    if (window.starBurst) window.starBurst(ball.x, floor() - ball.h - R);
  }

  function bat() {
    ball.held = false;
    var back = Math.random() < 0.25;         // now and then it flips the ball back over its head
    var dir = back ? -cat.dir : cat.dir;
    ball.vx = dir * (back ? 220 + Math.random() * 160 : 260 + Math.random() * 380);
    ball.vy = back ? 560 + Math.random() * 180 : 220 + Math.random() * 360;
    ball.h = 2;
    ball.spin = ball.vx / R;
    go('bat');
  }

  function sleep() {
    go('sleep');
    catEl.classList.add('asleep');
    addZs();
  }

  function addZs() {
    for (var i = 0; i < 3; i++) {
      var z = document.createElement('span');
      z.className = 'kitty-z';
      z.textContent = 'z';
      z.style.left = cat.x + cat.dir * 22 * S + 'px';
      z.style.bottom = 34 * S + 'px';
      z.style.fontSize = (10 + 2 * i) * S + 'px';
      z.style.animationDelay = 0.5 + i + 's';
      z.style.setProperty('--zx', cat.dir * 10 + 'px');
      root.appendChild(z);
      zs.push(z);
    }
  }

  function removeZs() {
    for (var i = 0; i < zs.length; i++) zs[i].remove();
    zs = [];
  }

  function wake(stretch) {
    catEl.classList.remove('asleep');
    removeZs();
    go(stretch ? 'stretch' : 'idle');
    start();
  }

  function pop(text, color) {               // a heart or a "!" over its head
    var s = document.createElement('span');
    s.className = 'kitty-pop';
    s.textContent = text;
    s.style.color = color;
    s.style.fontSize = 16 * S + 'px';
    s.style.left = cat.x + cat.dir * 18 * S - 5 * S + 'px';
    s.style.bottom = cat.h + 46 * S + 'px';
    root.appendChild(s);
    setTimeout(function () { s.remove(); }, 1000);
  }

  // The visitor played with the ball.
  function excite() {
    cat.interest = 2 + Math.floor(Math.random() * 2);   // catches before it loses interest
    if (cat.state === 'sleep') { wake(false); pop('!', 'var(--accent)'); }
    else if (cat.state === 'hold') { ball.held = false; go('idle'); }
    else if (cat.state === 'idle') cat.t = 0;
  }

  // ---------- The ball ----------
  function moveBall(dt) {
    if (ball.drag) return;
    if (ball.held) {                         // slides under the paws
      ball.x += (cat.x + cat.dir * PAW - ball.x) * (1 - Math.exp(-dt * 18));
      ball.h = ball.vx = ball.vy = ball.spin = 0;
      return;
    }
    var top = Math.max(0, FLOOR - 2 * R - 70);   // stays below the top bar
    if (ball.h > 0 || ball.vy > 0) ball.vy -= GRAVITY * dt;
    ball.x += ball.vx * dt;
    ball.h += ball.vy * dt;
    if (ball.h <= 0) {
      ball.h = 0;
      if (ball.vy < -140) { ball.vy *= -0.5; ball.vx *= 0.85; } else ball.vy = 0;
    } else if (ball.h > top) {
      ball.h = top;
      ball.vy = -Math.abs(ball.vy) * 0.4;
    }
    if (ball.x < R) { ball.x = R; ball.vx = Math.abs(ball.vx) * 0.6; }
    else if (ball.x > W - R) { ball.x = W - R; ball.vx = -Math.abs(ball.vx) * 0.6; }
    if (ball.h === 0 && ball.vy === 0) {     // rolling along the ground
      ball.vx *= Math.exp(-1.5 * dt);
      if (Math.abs(ball.vx) < 5) ball.vx = 0;
      ball.spin = ball.vx / R;
    }
    ball.ang += ball.spin * dt;
  }

  // Drag it and let go to throw it; a tap tosses it up.
  ballEl.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    e.preventDefault();
    try { ballEl.setPointerCapture(e.pointerId); } catch (err) {}
    var now = performance.now();
    ball.drag = {
      id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: 0,
      ox: e.clientX - ball.x, oy: e.clientY - (floor() - ball.h - R),
      trail: [[now, e.clientX, e.clientY]]
    };
    ball.held = false;
    ball.vx = ball.vy = ball.spin = 0;
    excite();
    start();
  });

  ballEl.addEventListener('pointermove', function (e) {
    var d = ball.drag;
    if (!d || e.pointerId !== d.id) return;
    d.moved = Math.max(d.moved, Math.abs(e.clientX - d.x0) + Math.abs(e.clientY - d.y0));
    ball.x = clamp(e.clientX - d.ox, R, W - R);
    ball.h = clamp(FLOOR - (e.clientY - d.oy) - R, 0, Math.max(0, FLOOR - 2 * R - 70));
    d.trail.push([performance.now(), e.clientX, e.clientY]);
    if (d.trail.length > 12) d.trail.shift();
  });

  function letGo(e) {
    var d = ball.drag;
    if (!d || e.pointerId !== d.id) return;
    ball.drag = null;
    if (d.moved < 8) {
      ball.vx = (Math.random() < 0.5 ? -1 : 1) * (160 + Math.random() * 200);
      ball.vy = 520 + Math.random() * 200;
    } else {
      // throw with the speed of the last tenth of a second of the drag
      var now = performance.now(), trail = d.trail.concat([[now, e.clientX, e.clientY]]), first = null;
      for (var i = 0; i < trail.length; i++) if (now - trail[i][0] < 100) { first = trail[i]; break; }
      var span = first ? (now - first[0]) / 1000 : 0;
      if (span > 0.01) {
        ball.vx = clamp((e.clientX - first[1]) / span, -2600, 2600);
        ball.vy = clamp(-(e.clientY - first[2]) / span, -2600, 2600);
      }
    }
    ball.spin = ball.vx / R;
    start();
  }
  ballEl.addEventListener('pointerup', letGo);
  ballEl.addEventListener('pointercancel', letGo);

  // Petting.
  part.all.addEventListener('click', function () {
    pop('\u2665', '#f472b6');
    if (cat.state === 'sleep') wake(true);
    else {
      if (cat.state === 'idle') cat.t = 0;
      if (!cat.hop && cat.state !== 'pounce') cat.hop = 0.32;
      start();
    }
  });

  // ---------- Drawing ----------
  // The pose each state is aiming for; the drawing eases toward it.
  function aim() {
    var T = { by: 0, hy: 0, hr: 0, tr: Math.sin(clock * 2.3) * 14 + 4, tilt: 0, l0: 0, l1: 0, l2: 0, l3: 0 };
    // where the ball is as the kitten's head sees it (x forward, y up)
    var fx = (ball.x - cat.x) * cat.dir - 16 * K, fy = ball.h + R - cat.h - 30 * K;
    var look = clamp(-Math.atan2(fy, Math.max(Math.abs(fx), 30 * S)) * DEG, -32, 24);
    var st = cat.state, t = cat.t, s;
    T.ex = clamp(fx / 150, -1, 1) * 0.7;
    T.ey = -clamp(fy / 150, -1, 1) * 0.6;

    if (st === 'sleep') { T.by = 7; T.hy = 7.5; T.hr = 7; T.tr = 0; }
    else if (st === 'stretch') {
      // front down and paws reaching forward, rear and tail up
      s = Math.sin(Math.min(1, t / 1.1) * Math.PI);
      T.tilt = 13 * s; T.by = 2 * s; T.hr = -24 * s; T.tr = 14 + 18 * s;
      T.l1 = T.l3 = -62 * s; T.l0 = T.l2 = -12 * s;
    } else if (st === 'crouch') {
      T.by = 4; T.hr = clamp(look, -14, 18); T.tilt = Math.sin(clock * 26) * 1.8;
      T.tr = Math.sin(clock * 15) * 16 - 6; T.l0 = T.l2 = 10; T.l1 = T.l3 = -6;
    } else if (st === 'pounce') {
      s = t / cat.jumpT;
      T.by = -1; T.tilt = -14 + 26 * s; T.hr = 4; T.tr = -48;
      T.l0 = T.l2 = 50; T.l1 = T.l3 = -62 + (s > 0.75 ? (s - 0.75) * 200 : 0);
    } else if (st === 'hold') {
      T.by = 4.5; T.hr = 16; T.tr = Math.sin(clock * 4) * 18 + 6;
      T.l3 = -78; T.l1 = -24; T.l0 = T.l2 = 4;
    } else if (st === 'bat') {
      T.by = 3; T.hr = clamp(look, -32, 10); T.tr = -10;
      T.l3 = t < 0.18 ? -78 - 50 * Math.min(1, t / 0.12) : -30; T.l1 = -20;
    } else T.hr = look;                      // idle, watch, chase

    // legs trot while it moves along the ground
    var v = Math.abs(cat.vx);
    T.gait = v > 10 && (st === 'chase' || st === 'watch' || st === 'idle');
    if (T.gait) {
      var a = Math.min(1, v / RUN), A = 12 + 30 * a;
      s = Math.sin(cat.phase);
      T.l1 = T.l2 = A * s; T.l0 = T.l3 = -A * s;
      T.by = -Math.abs(Math.cos(cat.phase)) * 1.6 * a;
      T.tr = -20 - 25 * a + Math.sin(clock * 9) * 5;
    }
    return T;
  }

  function n(v) { return Math.round(v * 100) / 100; }
  // An explicit value, since an empty one would fall back to the drawing's display="none".
  function show(el, on) { el.style.display = on ? 'inline' : 'none'; }

  function draw(dt) {
    var T = aim(), e = 1 - Math.exp(-dt * 16);
    for (var i = 0; i < KEYS.length; i++) {
      var key = KEYS[i];
      // a trot is followed exactly (easing would flatten it); everything else eases
      pose[key] += (T[key] - pose[key]) * (T.gait && (key === 'by' || key.charAt(0) === 'l') ? 1 : e);
    }

    catEl.style.transform = 'translate(' + n(cat.x - CW / 2) + 'px,' + n(-cat.h) + 'px) scaleX(' + cat.dir + ')';
    ballEl.style.transform = 'translate(' + n(ball.x - HIT / 2) + 'px,' + n(HIT / 2 - ball.h - R) + 'px) rotate(' + n(ball.ang * DEG) + 'deg)';

    var by = pose.by;
    part.all.setAttribute('transform', 'rotate(' + n(pose.tilt) + ' 40 58)');
    part.body.setAttribute('transform', 'translate(0 ' + n(by) + ')');
    part.tail.setAttribute('transform', 'translate(0 ' + n(by) + ') rotate(' + n(pose.tr) + ' 21 40)');
    part.head.setAttribute('transform', 'translate(0 ' + n(by + pose.hy) + ') rotate(' + n(pose.hr) + ' 50 38)');
    var loaf = by > 5;                       // settled into a loaf: legs tucked away, tail wrapped round
    for (i = 0; i < 4; i++) {
      part.legs[i].setAttribute('transform', 'translate(0 ' + n(by) + ') rotate(' + n(pose['l' + i]) + ' ' + HIPS[i] + ' 44)');
      part.legRects[i].setAttribute('height', n(Math.max(4, LEG - by)));
      show(part.legs[i], !loaf);
    }
    show(part.tail, !loaf);
    show(part.tail2, loaf);

    cat.blink -= dt;
    if (cat.blink < 0) cat.blink = 2.5 + Math.random() * 3.5;
    var shut = cat.state === 'sleep' || cat.happy > 0 || cat.blink < 0.12;
    show(part.eyes, !shut);
    show(part.shut, shut);
    part.eyes.setAttribute('transform', 'translate(' + n(T.ex) + ' ' + n(T.ey) + ')');
  }

  // ---------- Loop: runs only while something moves ----------
  var running = false, last = 0;
  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }
  function frame(now) {
    var dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    step(dt);
    draw(dt);
    var still = !ball.drag && !ball.held && ball.h === 0 && ball.vx === 0 && ball.vy === 0;
    if (cat.state === 'sleep' && cat.t > 1.5 && still) { running = false; return; }
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', function () {
    measure();
    cat.x = clamp(cat.x, CW / 2, W - CW / 2);
    ball.x = clamp(ball.x, R, W - R);
    if (cat.state === 'sleep') { removeZs(); addZs(); }
    draw(0);
  });

  // It starts out asleep.
  sleep();
  draw(0);
})();
