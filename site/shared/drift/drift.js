/*
  drift, the finale: starts the nebula's motion and lets it rest.

  Over a long cycle the nebula glows up from the dark. The gas swells around its core and turns
  from its dim state into the whole height: the bright gas with the blue light behind it. At the
  height, blue flashes run through the gas from one place to the next. Then it all recedes into
  the dark and rests there. Dust drifts slowly in front, and single stars twinkle.

  One timer, the beat, changes all of it in the same tick: nothing changes between two ticks,
  and each change is small enough that the slow motion still reads as smooth. Only opacity and
  transform change, so the graphics card only puts the same pictures together again. The timer
  runs only while the tab is visible and the window has the focus. People who ask for less
  motion get the still picture.

  Kept light: every layer the browser keeps apart costs work on every beat, so there are few.
  At most five pictures as large as the window are drawn (the deep field with its stars, the gas
  at rest, the whole height, the dust, the grain), and four at rest and at the height, when one
  of the two pictures of gas is fully out; ten small flashes; a few dozen stars that twinkle. The
  dense field of stars stands still in the deep field's picture.

  For measuring and review:
    ?motion=always   keeps it moving without the focus
    ?at=48           starts the clock at that second of the cycle (48 is the height)
*/
(function () {
  'use strict';

  var root = document.querySelector('.drift');
  if (!root || !window.matchMedia) return;

  var folder = document.currentScript ? document.currentScript.src.replace(/[^/]*$/, '') : 'drift/';
  var query = location.search.slice(1);
  var always = /(?:^|&)motion=always(?:&|$)/.test(query);
  var startAt = parseFloat((/(?:^|&)at=([0-9.]+)(?:&|$)/.exec(query) || [])[1]) || 0;
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  // The page may set these on .drift or above it; see site.css.
  var style = getComputedStyle(root);
  var number = function (name, fallback) {
    var value = parseFloat(style.getPropertyValue(name));
    return isFinite(value) ? value : fallback;
  };
  var beat = Math.max(100, number('--drift-beat', 250));   // milliseconds between two changes
  // 1 = the distances below. Not above 1.15: the picture is only that much larger than needed.
  var reach = Math.min(1.15, Math.max(0, number('--drift-reach', 1)));
  var pace = Math.max(0, number('--drift-pace', 1));        // 1 = the periods below, 2 = twice as fast
  var density = Math.min(2, Math.max(0, number('--drift-stars', 1)));   // 1 = the number of stars below, 0 = none
  var cycle = Math.max(24, number('--drift-cycle', 96));    // seconds from one rest to the next, at pace 1
  var swell = Math.min(1.5, Math.max(0, number('--drift-swell', 1)));   // 1 = the growth below, 0 = none
  var flare = Math.min(1.5, Math.max(0, number('--drift-flashes', 1))); // 1 = the flashes below, 0 = none

  // ------------------------------------------------------------ the cycle

  // One cycle, as shares of it: the nebula glows up, stays at its height, recedes, and rests in
  // the dark for the remainder (0.08).
  var RISE = 0.40, HOLD = 0.18, FALL = 0.34;
  var GROW = 0.045;          // the gas and its light are 4.5% larger at the height, grown from the core
  // gas-b holds the whole height, gas-a under it included, so gas-a fades out as gas-b fades in:
  // as 1 - g^4, which comes closest to the first finale's blend of three separate pictures.
  var REST_FADE = 4;
  var TURN = 2 * Math.PI;

  function ease(t) {
    return t * t * (3 - 2 * t);
  }

  // 0 in the dark, 1 at the height.
  function glow(u) {
    u -= Math.floor(u);
    if (u < RISE) return ease(u / RISE);
    if (u < RISE + HOLD) return 1;
    if (u < RISE + HOLD + FALL) return 1 - ease((u - RISE - HOLD) / FALL);
    return 0;
  }

  // The gas swings on a slow closed path and the dust the other way, in front of it. Distances
  // are per cent of the picture's own width and height, periods are seconds.
  var GAS_PATH = { x: 1.0, xPeriod: 184, y: 0.7, yPeriod: 232 };
  var DUST_PATH = { x: -2.2, xPeriod: 168, y: 1.3, yPeriod: 248 };

  function swing(path, t) {
    return 'translate3d(' + (path.x * reach * Math.sin(TURN * t / path.xPeriod)).toFixed(3) + '%,' +
      (path.y * reach * Math.sin(TURN * t / path.yPeriod)).toFixed(3) + '%,0)';
  }

  // ------------------------------------------------------------ the flashes

  // The places where a flash can appear, as shares of the picture's width and height, in the
  // order of the cells of flashes.avif (five to a row) and along the bank from left to right.
  // tools/render-nebula.mjs prints them.
  var SITES = [[0.3700, 0.3000], [0.4600, 0.3600], [0.5050, 0.2400], [0.5650, 0.3600], [0.6400, 0.2000],
    [0.7300, 0.3600], [0.7600, 0.1400], [0.8650, 0.1200], [0.9100, 0.2400], [0.8950, 0.4000]];
  var SITE_W = 0.21, SITE_H = 0.28;   // the size of each, as shares of the picture
  var ATLAS_COLS = 5, ATLAS_ROWS = 2;
  // One flash, as its brightness against seconds: it lights, flickers once, and fades.
  var FLASH = [[0, 0], [0.25, 0.55], [0.5, 1], [0.75, 0.62], [1, 0.85], [1.25, 0.66], [1.75, 0.4],
    [2.25, 0.22], [2.75, 0.1], [3.25, 0.04], [3.75, 0]];
  var FLASH_LIGHT = 0.9;     // the brightest a flash gets
  var RIPPLE_STEP = 0.5;     // seconds from one place to the next in a ripple

  function flashAt(seconds) {
    if (seconds <= 0) return 0;
    for (var i = 1; i < FLASH.length; i++) {
      if (seconds <= FLASH[i][0]) {
        var a = FLASH[i - 1], b = FLASH[i];
        return a[1] + (b[1] - a[1]) * (seconds - a[0]) / (b[0] - a[0]);
      }
    }
    return 0;
  }

  function seeded(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      var r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  // The flashes of one cycle, as [place, second of the cycle, strength]. Each cycle has its
  // own, the same on every visit: one or two faint ones while the nebula glows up, like
  // lightning far off; three ripples at the height, each running along the bank from one place
  // to its neighbours; one faint one as it recedes.
  var plan = { cycle: -1, list: [] };
  function planFor(c) {
    if (plan.cycle === c) return plan.list;
    var random = seeded(20261218 + c * 7919);
    var list = [];
    var place = function () { return Math.floor(random() * SITES.length); };
    var faint = 1 + Math.floor(random() * 2);
    for (var f = 0; f < faint; f++) list.push([place(), (0.25 + 0.13 * random()) * cycle, 0.3 + 0.15 * random()]);
    for (var r = 0; r < 3; r++) {
      var from = (RISE + 0.01 + (HOLD - 0.05) * (r + 0.7 * random()) / 3) * cycle;
      var site = place(), way = random() < 0.5 ? -1 : 1, steps = 3 + Math.floor(random() * 3);
      var strength = 0.8 + 0.2 * random();
      for (var s = 0; s < steps; s++) {
        list.push([site, from, strength * (1 - 0.13 * s)]);
        from += rippleGap(random);
        if (site + way < 0 || site + way >= SITES.length) way = -way;
        site += way;
      }
    }
    list.push([place(), (RISE + HOLD + 0.03 + 0.05 * random()) * cycle, 0.35]);
    // Each starts on a beat, so the steps of its flicker fall on the beat as drawn above.
    var onBeat = beat / 1000 * (pace || 1);
    for (var k = 0; k < list.length; k++) list[k][1] = Math.round(list[k][1] / onBeat) * onBeat;
    plan = { cycle: c, list: list };
    return list;
  }

  // One or two steps of a ripple, in the nebula's own seconds.
  function rippleGap(random) {
    return RIPPLE_STEP * (1 + Math.floor(random() * 2)) * pace;
  }

  // ------------------------------------------------------------ the stars

  // The stars that twinkle. As in a real sky there are many faint ones and few bright ones,
  // most are white, some blue-white, a few warm. Each wavers at two slow rhythms of its own,
  // so no two keep time and none repeats soon; a bright star wavers more visibly than a
  // faint one. They come out one after the other when the motion first starts.
  // Each is a layer of its own, and the browser's work on every beat grows with the number of
  // layers: these few dozen cost less than the first design's stars. The many fine stars that
  // stand still are in stars.webp.
  var STAR_AREA = 16000;      // one star for this many square pixels of the window
  var STAR_MOST = 100;
  var STAR_TINTS = ['#eef2f7', '#eef2f7', '#eef2f7', '#d2deef', '#d2deef', '#b9c9e0', '#f2e8da'];
  var stars = [];

  function sky() {
    var random = seeded(20261218);        // the same sky on every visit
    var count = Math.min(STAR_MOST, Math.round(root.clientWidth * root.clientHeight / STAR_AREA * density));
    var box = document.createElement('div');
    box.className = 'drift__stars';
    for (var i = 0; i < count; i++) {
      var light = Math.pow(random(), 2.6);            // 0 faint .. 1 bright
      var size = (0.9 + 1.6 * light).toFixed(2);
      var tint = STAR_TINTS[Math.floor(random() * STAR_TINTS.length)];
      var el = document.createElement('i');
      el.style.cssText = 'left:' + (random() * 100).toFixed(2) + '%;top:' + (random() * 100).toFixed(2) +
        '%;width:' + size + 'px;height:' + size + 'px;background:' + tint +
        (light > 0.45 ? ';box-shadow:0 0 ' + (2 + 5 * light).toFixed(1) + 'px ' + tint + '73' : '');
      box.appendChild(el);
      stars.push({
        el: el,
        light: 0.5 + 0.5 * light,                     // its brightness at its brightest
        waver: 0.28 + 0.34 * random() + 0.14 * light, // the share of it that comes and goes
        slow: 3.6 + 5.8 * random(),                   // seconds
        quick: 1.1 + 1.3 * random(),
        slowAt: TURN * random(),
        quickAt: TURN * random(),
        out: Math.floor(random() * 24),               // the tick at which it starts to come out
        shown: 0
      });
    }
    return box;
  }

  // ------------------------------------------------------------ the layers

  var gas = null;      // the box that carries the gas at rest, the whole height and the flashes
  var gasA = null, gasB = null, dust = null;
  var flashes = [];
  var building = false;
  var timer = 0;
  // Counts only the time spent moving, so a rest leaves no jump.
  var ticks = pace ? Math.round(startAt / pace * 1000 / beat) : 0;
  var firstTick = ticks;

  function pose() {
    var seconds = ticks * beat / 1000;   // time spent moving
    var t = seconds * pace;              // the nebula's own time
    var u = t / cycle;
    var g = glow(u);

    gas.style.transform = swing(GAS_PATH, t) + ' scale(' + (1 + GROW * swell * g).toFixed(5) + ')';
    gasA.style.opacity = (1 - Math.pow(g, REST_FADE)).toFixed(3);
    gasB.style.opacity = g.toFixed(3);
    dust.style.transform = swing(DUST_PATH, t);

    // The flashes of this cycle that are alight now. A flash keeps real seconds: the pace
    // stretches the cycle, not the flicker.
    if (flashes.length) {
      var c = Math.floor(u), into = (u - c) * cycle;
      var list = planFor(c), lit = [];
      for (var k = 0; k < list.length; k++) {
        var value = flashAt((into - list[k][1]) / (pace || 1)) * list[k][2];
        if (value > (lit[list[k][0]] || 0)) lit[list[k][0]] = value;
      }
      for (var f = 0; f < flashes.length; f++) {
        var shown = Math.round((lit[f] || 0) * FLASH_LIGHT * flare * 100) / 100;
        if (shown !== flashes[f].shown) {
          flashes[f].el.style.opacity = shown;
          flashes[f].shown = shown;
        }
      }
    }

    // The stars keep their own time: the nebula's pace does not hurry them.
    for (var j = 0; j < stars.length; j++) {
      var s = stars[j];
      var dim = 0.5 + 0.3 * Math.sin(TURN * seconds / s.slow + s.slowAt) + 0.2 * Math.sin(TURN * seconds / s.quick + s.quickAt);
      var risen = Math.min(1, Math.max(0, (ticks - firstTick - s.out) / 8));
      // In steps of a fiftieth: a star whose brightness has not changed is left alone.
      var star = Math.round(s.light * (1 - s.waver * dim) * risen * 50) / 50;
      if (star !== s.shown) {
        s.el.style.opacity = star;
        s.shown = star;
      }
    }
  }

  function step() {
    ticks += 1;
    pose();
  }

  function picture(file, name) {
    var img = new Image();
    img.alt = '';
    img.decoding = 'async';
    img.src = folder + file;
    if (name) img.className = name;
    return img;
  }

  function build() {
    building = true;
    gasA = picture('gas-a.avif');
    gasB = picture('gas-b.avif');
    dust = picture('dust.avif');
    // The flashes are drawn by drift.css from this picture: loaded here so that it is ready.
    var atlas = flare ? picture('flashes.avif') : null;
    var made = [gasA, gasB, dust].concat(atlas ? [atlas] : []);
    var ready = made.map(function (img) {
      return img.decode ? img.decode() : new Promise(function (done, fail) { img.onload = done; img.onerror = fail; });
    });
    Promise.all(ready).then(function () {
      gas = document.createElement('div');
      gas.className = 'drift__gas';
      gas.appendChild(gasA);
      gas.appendChild(gasB);
      if (atlas) {
        for (var i = 0; i < SITES.length; i++) {
          var el = document.createElement('i');
          el.className = 'drift__flash';
          el.style.cssText = 'left:' + ((SITES[i][0] - SITE_W / 2) * 100).toFixed(2) + '%;top:' + ((SITES[i][1] - SITE_H / 2) * 100).toFixed(2) +
            '%;width:' + (SITE_W * 100).toFixed(2) + '%;height:' + (SITE_H * 100).toFixed(2) + '%;background-position:' +
            (i % ATLAS_COLS / (ATLAS_COLS - 1) * 100).toFixed(2) + '% ' + (Math.floor(i / ATLAS_COLS) / (ATLAS_ROWS - 1) * 100).toFixed(2) + '%';
          gas.appendChild(el);
          flashes.push({ el: el, shown: 0 });
        }
      }
      var box = density ? sky() : null;
      pose();
      // Back to front: the gas with its light, and the flashes; the stars; the dust, which
      // hides the stars behind it.
      root.appendChild(gas);
      if (box) root.appendChild(box);
      root.appendChild(dust);
      root.setAttribute('data-drift', 'layers');
      update();
    }, function () {
      // A picture did not load or this browser cannot read it: the still picture stays.
    });
  }

  function wanted() {
    return !calm.matches && document.visibilityState === 'visible' && (always || document.hasFocus());
  }

  function update() {
    var on = wanted();
    if (on && !gas) {
      if (!building) build();
      return;
    }
    if (on && !timer) timer = window.setInterval(step, beat);
    if (!on && timer) {
      window.clearInterval(timer);
      timer = 0;
    }
  }

  document.addEventListener('visibilitychange', update);
  window.addEventListener('focus', update);
  window.addEventListener('blur', update);
  window.addEventListener('pageshow', update);
  window.addEventListener('pagehide', update);
  if (calm.addEventListener) calm.addEventListener('change', update);
  update();
})();
