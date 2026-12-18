/*
  drift: starts the nebula's motion and lets it rest.

  The gas and the dust become three layers, and single stars are added that twinkle. One
  timer, the beat, moves and fades all of them in the same tick: nothing changes between two
  ticks. The timer runs only while the tab is visible and the window has the focus. People
  who ask for less motion get the still picture.
  For measuring, ?motion=always in the address keeps it moving without the focus.
*/
(function () {
  'use strict';

  var root = document.querySelector('.drift');
  if (!root || !window.matchMedia) return;

  var folder = document.currentScript ? document.currentScript.src.replace(/[^/]*$/, '') : 'drift/';
  var always = /(?:^|&)motion=always(?:&|$)/.test(location.search.slice(1));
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

  // Each layer swings on a slow closed path. Distances are per cent of the picture's own
  // width and height, periods are seconds. "fade" is the opacity at the start and at the far
  // end of the cross-fade. The two gas layers are two states of the same gas: they travel
  // together and one turns into the other. The dust travels the other way, in front of them.
  var CROSS_FADE = 64;
  var plan = [
    { file: 'gas-a.avif', x: 1.3, xPeriod: 184, y: 0.9, yPeriod: 232, fade: [1, 0.25] },
    { file: 'gas-b.avif', x: 1.3, xPeriod: 184, y: 0.9, yPeriod: 232, fade: [0, 0.9] },
    { file: 'dust.avif', x: -2.2, xPeriod: 168, y: 1.3, yPeriod: 248, fade: [1, 1] }
  ];

  // The stars that twinkle. As in a real sky there are many faint ones and few bright ones,
  // most are white, some blue-white, a few warm. Each wavers at two slow rhythms of its own,
  // so no two keep time and none repeats soon; a bright star wavers more visibly than a
  // faint one. They come out one after the other when the motion first starts.
  var STAR_AREA = 11000;      // one star for this many square pixels of the window
  var STAR_MOST = 140;
  var STAR_TINTS = ['#eef2f7', '#eef2f7', '#eef2f7', '#d2deef', '#d2deef', '#b9c9e0', '#f2e8da'];
  var TURN = 2 * Math.PI;
  var stars = [];

  function sky() {
    var seed = 20261218;        // the same sky on every visit
    var random = function () {
      seed = (seed + 0x6D2B79F5) | 0;
      var r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
    var count = Math.min(STAR_MOST, Math.round(root.clientWidth * root.clientHeight / STAR_AREA * density));
    var box = document.createElement('div');
    box.className = 'drift__stars';
    for (var i = 0; i < count; i++) {
      var light = Math.pow(random(), 2.4);            // 0 faint .. 1 bright
      var size = (1.1 + 1.6 * light).toFixed(2);
      var tint = STAR_TINTS[Math.floor(random() * STAR_TINTS.length)];
      var el = document.createElement('i');
      el.style.cssText = 'left:' + (random() * 100).toFixed(2) + '%;top:' + (random() * 100).toFixed(2) +
        '%;width:' + size + 'px;height:' + size + 'px;background:' + tint +
        (light > 0.45 ? ';box-shadow:0 0 ' + (2 + 5 * light).toFixed(1) + 'px ' + tint + '73' : '');
      box.appendChild(el);
      stars.push({
        el: el,
        light: 0.55 + 0.45 * light,                   // its brightness at its brightest
        waver: 0.28 + 0.34 * random() + 0.14 * light, // the share of it that comes and goes
        slow: 3.6 + 5.8 * random(),                   // seconds
        quick: 1.1 + 1.3 * random(),
        slowAt: TURN * random(),
        quickAt: TURN * random(),
        out: Math.floor(random() * 16),               // the tick at which it starts to come out
        shown: 0
      });
    }
    return box;
  }

  var layers = null;   // the three pictures, once they are ready
  var building = false;
  var timer = 0;
  var ticks = 0;       // counts only the time spent moving, so a rest leaves no jump

  function pose() {
    var t = ticks * beat / 1000 * pace;
    var turn = 2 * Math.PI * t;
    var cross = (1 - Math.cos(turn / CROSS_FADE)) / 2;
    for (var i = 0; i < plan.length; i++) {
      var p = plan[i];
      var x = p.x * reach * Math.sin(turn / p.xPeriod);
      var y = p.y * reach * Math.sin(turn / p.yPeriod);
      layers[i].style.transform = 'translate3d(' + x.toFixed(3) + '%,' + y.toFixed(3) + '%,0)';
      layers[i].style.opacity = (p.fade[0] + (p.fade[1] - p.fade[0]) * cross).toFixed(3);
    }
    // The stars keep their own time: the nebula's pace does not hurry them.
    var seconds = ticks * beat / 1000;
    for (var j = 0; j < stars.length; j++) {
      var s = stars[j];
      var dim = 0.5 + 0.3 * Math.sin(TURN * seconds / s.slow + s.slowAt) + 0.2 * Math.sin(TURN * seconds / s.quick + s.quickAt);
      var risen = Math.min(1, Math.max(0, (ticks - s.out) / 8));
      // In steps of a fiftieth: a star whose brightness has not changed is left alone.
      var value = Math.round(s.light * (1 - s.waver * dim) * risen * 50) / 50;
      if (value !== s.shown) {
        s.el.style.opacity = value;
        s.shown = value;
      }
    }
  }

  function step() {
    ticks += 1;
    pose();
  }

  function build() {
    building = true;
    var made = plan.map(function (p) {
      var img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.src = folder + p.file;
      return img;
    });
    var ready = made.map(function (img) {
      return img.decode ? img.decode() : new Promise(function (done, fail) { img.onload = done; img.onerror = fail; });
    });
    Promise.all(ready).then(function () {
      layers = made;
      var box = density ? sky() : null;
      pose();
      // Back to front: the gas, the stars, the dust. The dust hides the stars behind it.
      for (var i = 0; i < made.length; i++) {
        if (box && plan[i].file === 'dust.avif') root.appendChild(box);
        root.appendChild(made[i]);
      }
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
    if (on && !layers) {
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
