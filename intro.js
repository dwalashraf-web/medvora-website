/* MEDVORA opening animations: photo scenes from the founder's storyboard, canvas overlays and Web Audio sound.
   Story: the heart beats -> blood travels down the aorta and renal artery into the kidney ->
   zoom into a glomerulus that filters it -> filtrate runs down the tubule -> a drop of urine falls ->
   the drop's ripple becomes the MEDVORA mark. Plays once per browser session; "Replay intro" in the footer. */
(function () {
  var KEY = 'medvora_intro_seen';
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function seen() { try { return sessionStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function markSeen() { try { sessionStorage.setItem(KEY, '1'); } catch (e) {} }

  // ---------- geometry helpers ----------
  function cubic(a, b, c, d, t) {
    var u = 1 - t;
    return [u*u*u*a[0] + 3*u*u*t*b[0] + 3*u*t*t*c[0] + t*t*t*d[0],
            u*u*u*a[1] + 3*u*u*t*b[1] + 3*u*t*t*c[1] + t*t*t*d[1]];
  }
  // segs: [['M',x,y],['L',x,y],['C',x1,y1,x2,y2,x,y]]
  function path(segs) {
    var pts = [], cur = null;
    segs.forEach(function (s) {
      if (s[0] === 'M') { cur = [s[1], s[2]]; pts.push(cur); }
      else if (s[0] === 'L') { var e = [s[1], s[2]]; for (var i = 1; i <= 20; i++) pts.push([cur[0] + (e[0]-cur[0])*i/20, cur[1] + (e[1]-cur[1])*i/20]); cur = e; }
      else { var b = [s[1], s[2]], c = [s[3], s[4]], d = [s[5], s[6]], a = cur; for (var j = 1; j <= 40; j++) pts.push(cubic(a, b, c, d, j/40)); cur = d; }
    });
    var cum = [0];
    for (var k = 1; k < pts.length; k++) cum.push(cum[k-1] + Math.hypot(pts[k][0]-pts[k-1][0], pts[k][1]-pts[k-1][1]));
    var len = cum[cum.length-1];
    return {
      len: len, pts: pts,
      traceOffset: function (ctx, off, frac) {
        var target = (frac === undefined ? 1 : frac) * len; ctx.beginPath();
        for (var i = 0; i < pts.length && cum[i] <= target; i++) {
          var a = pts[Math.max(0, i-1)], b = pts[Math.min(pts.length-1, i+1)], dx = b[0]-a[0], dy = b[1]-a[1], l = Math.hypot(dx, dy) || 1;
          var x = pts[i][0] - dy/l*off, y = pts[i][1] + dx/l*off; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
      },
      tangent: function (u) { var a = this.at(Math.max(0, u - .004)), b = this.at(Math.min(1, u + .004)); return Math.atan2(b[1]-a[1], b[0]-a[0]); },
      at: function (u) {
        u = Math.max(0, Math.min(1, u)); var target = u*len, lo = 0, hi = cum.length-1;
        while (hi - lo > 1) { var m = (lo + hi) >> 1; if (cum[m] < target) lo = m; else hi = m; }
        var f = (target - cum[lo]) / ((cum[hi] - cum[lo]) || 1);
        return [pts[lo][0] + (pts[hi][0]-pts[lo][0])*f, pts[lo][1] + (pts[hi][1]-pts[lo][1])*f];
      },
      trace: function (ctx, frac) {
        var target = (frac === undefined ? 1 : frac) * len;
        ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
        for (var i = 1; i < pts.length && cum[i] <= target; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        if (frac < 1) { var p = this.at(frac); ctx.lineTo(p[0], p[1]); }
      }
    };
  }
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function prog(t, a, b) { return clamp((t - a) / (b - a)); }
  function ease(x) { return x < .5 ? 4*x*x*x : 1 - Math.pow(-2*x + 2, 3)/2; }
  function g(x, w) { return Math.exp(-(x/w)*(x/w)); }

  // heart rhythm: "lub-dub" every 800 ms
  var BEAT0 = 300, PERIOD = 800;
  function beat(t) {
    var n = Math.round((t - BEAT0) / PERIOD), v = 0;
    for (var k = n - 1; k <= n + 1; k++) {
      var b = BEAT0 + k*PERIOD; if (b < 0) continue;
      v += g(t - b, 70) + .55*g(t - b - 230, 70);
    }
    return v;
  }
  function ecg(t) {
    var n = Math.round((t - BEAT0) / PERIOD), y = 0;
    for (var k = n - 1; k <= n + 1; k++) {
      var b = BEAT0 + k*PERIOD; if (b < 0) continue; var d = t - b;
      y += -8*g(d + 120, 25) + 6*g(d + 16, 8) - 72*g(d, 10) + 24*g(d - 16, 9) - 14*g(d - 190, 45);
    }
    return y;
  }


  function dot(ctx, x, y, r, core, glow) {
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r*2.6, 0, 7); ctx.fill();
    ctx.fillStyle = core; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }
  function flow(ctx, p, t, t0, n, speed, r, core, glow, maxU) {
    if (t < t0) return; var travelled = (t - t0) * speed; maxU = maxU || 1;
    for (var i = 0; i < n; i++) {
      var u = ((travelled / p.len) + i / n) % 1;
      if (u * p.len > travelled) continue; if (u > maxU) continue;
      var q = p.at(u); dot(ctx, q[0], q[1], r, core, glow);
    }
  }
  function drop(ctx, x, y, r) {
    function shape() {
      ctx.beginPath();
      ctx.moveTo(x, y - 2.3*r);
      ctx.bezierCurveTo(x + .35*r, y - 1.5*r, x + r, y - .8*r, x + r, y);
      ctx.arc(x, y, r, 0, Math.PI);
      ctx.bezierCurveTo(x - r, y - .8*r, x - .35*r, y - 1.5*r, x, y - 2.3*r);
    }
    ctx.save();
    // faint warm light around it
    var hl = ctx.createRadialGradient(x, y - .4*r, r*.5, x, y - .4*r, r*3);
    hl.addColorStop(0, 'rgba(255,210,120,.12)'); hl.addColorStop(1, 'rgba(255,210,120,0)');
    ctx.fillStyle = hl; ctx.beginPath(); ctx.arc(x, y - .4*r, r*3, 0, 7); ctx.fill();
    // body: clear pale-amber liquid, darker and denser towards the rim (like a real droplet)
    shape();
    var body = ctx.createRadialGradient(x - .25*r, y - .35*r, r*.15, x, y - .2*r, r*1.5);
    body.addColorStop(0, 'rgba(255,236,170,.35)'); body.addColorStop(.55, 'rgba(232,180,70,.55)'); body.addColorStop(1, 'rgba(150,95,20,.9)');
    ctx.fillStyle = body; ctx.fill();
    // refracted light pooling at the bottom
    ctx.save(); shape(); ctx.clip();
    var pool = ctx.createRadialGradient(x + .15*r, y + .55*r, 0, x + .15*r, y + .55*r, r*.8);
    pool.addColorStop(0, 'rgba(255,240,190,.75)'); pool.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = pool; ctx.fillRect(x - r*2, y - r*3, r*4, r*5);
    ctx.restore();
    // thin bright rim
    shape(); ctx.lineWidth = Math.max(.8, r*.07); ctx.strokeStyle = 'rgba(255,245,215,.55)'; ctx.stroke();
    // specular highlights
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.beginPath(); ctx.ellipse(x - .38*r, y - .55*r, r*.16, r*.32, -.5, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath(); ctx.arc(x + .42*r, y + .3*r, r*.08, 0, 7); ctx.fill();
    ctx.restore();
  }



  function drawLogo(ctx, t, L0) {
    var e = ease(prog(t, L0, L0 + 1200));
    ctx.save(); ctx.translate(LOGO[0], LOGO[1]);
    var halo = ctx.createRadialGradient(0, 0, 10, 0, 0, 260);
    halo.addColorStop(0, 'rgba(92,184,255,' + .3*e + ')'); halo.addColorStop(1, 'rgba(92,184,255,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, 0, 260, 0, 7); ctx.fill();
    // rings echo the ripple
    [[96, .55], [136, .3], [180, .15]].forEach(function (r, k) {
      var rr = r[0]*ease(prog(t, L0 + k*120, L0 + 900 + k*120));
      ctx.globalAlpha = r[1]; ctx.strokeStyle = '#8fc8ff'; ctx.lineWidth = k ? 1.2 : 2;
      if (k === 1) ctx.setLineDash([4, 9]); else ctx.setLineDash([]);
      ctx.save(); ctx.rotate(t*.0002*(k ? -1 : 1)); ctx.beginPath(); ctx.arc(0, 0, rr, 0, 7); ctx.stroke(); ctx.restore();
    });
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    // core
    ctx.beginPath(); ctx.arc(0, 0, 78*e, 0, 7); ctx.fillStyle = '#0b1a33'; ctx.fill();
    ctx.strokeStyle = 'rgba(92,184,255,.7)'; ctx.lineWidth = 2.4; ctx.stroke();
    // M and V strokes drawn in
    var mpath = path([['M', -42, 35], ['L', -42, -31], ['L', 0, 11], ['L', 42, -31], ['L', 42, 35]]);
    var vpath = path([['M', -24, -7], ['L', 0, 40], ['L', 24, -7]]);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 8.5;
    var md = prog(t, L0 + 300, L0 + 1200); if (md > 0) { mpath.trace(ctx, md); ctx.strokeStyle = '#eef4fc'; ctx.stroke(); }
    var vd = prog(t, L0 + 700, L0 + 1400); if (vd > 0) { vpath.trace(ctx, vd); var vg = ctx.createLinearGradient(0, -10, 0, 40); vg.addColorStop(0, '#7cc6ff'); vg.addColorStop(1, '#2d7fff'); ctx.strokeStyle = vg; ctx.stroke(); }
    // a heartbeat runs across the ring once the mark is drawn
    var eb = prog(t, L0 + 1500, L0 + 2600);
    if (eb > 0 && eb < 1) {
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 96, 0, 7); ctx.clip();
      ctx.beginPath();
      for (var x = -96; x <= -96 + 192*eb; x += 2) { var yy = 60 + ecg(BEAT0 + (x + 20)*4) * .45; x === -96 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy); }
      ctx.strokeStyle = 'rgba(255,138,154,.8)'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
    }
    ctx.restore();
  }


  // ---------- sound (synthesised with Web Audio; no audio files) ----------
  var AC = null;
  function audioCtx() {
    try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); return AC; } catch (e) { return null; }
  }
  function env(g, at, peak, attack, decay) {
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  }
  function tone(out, at, type, f0, f1, sweep, peak, attack, decay) {
    var o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, at);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, at + sweep);
    env(g, at, peak, attack, decay); o.connect(g); g.connect(out);
    o.start(at); o.stop(at + attack + decay + .05);
  }
  var NOISE = null;
  function noise(out, at, dur, fA, fB, peak) {
    if (!NOISE) { NOISE = AC.createBuffer(1, AC.sampleRate*2, AC.sampleRate); var d = NOISE.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random()*2 - 1; }
    var src = AC.createBufferSource(), bp = AC.createBiquadFilter(), g = AC.createGain();
    src.buffer = NOISE; bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(fA, at); bp.frequency.exponentialRampToValueAtTime(fB, at + dur);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + dur*.6); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(bp); bp.connect(g); g.connect(out); src.start(at); src.stop(at + dur + .05);
  }
  var SFX = {
    beat: function (o, at, v) { v = v || 1; tone(o, at, 'sine', 95, 52, .09, .9*v, .006, .22); tone(o, at + .23, 'sine', 110, 64, .07, .55*v, .006, .18); },
    drip: function (o, at) { tone(o, at, 'sine', 520, 1650, .07, .55, .004, .16); tone(o, at + .09, 'sine', 900, 1900, .05, .15, .004, .1); },
    plop: function (o, at) { tone(o, at, 'sine', 380, 1250, .05, .5, .003, .14); tone(o, at + .02, 'sine', 180, 70, .25, .35, .005, .35); noise(o, at, .25, 2500, 900, .05); },
    tick: function (o, at) { tone(o, at, 'sine', 1320, 0, 0, .06, .003, .07); },
    whoosh: function (o, at, dur) { noise(o, at, dur, 250, 3200, .16); },
    chime: function (o, at) {
      [440, 554.37, 659.25, 880, 1108.73].forEach(function (f, i) {
        tone(o, at + i*.07, 'sine', f, 0, 0, .16, .02, 2.6);
        tone(o, at + i*.07, 'triangle', f*2, 0, 0, .025, .02, 1.4);
      });
      tone(o, at, 'sine', 110, 0, 0, .22, .25, 2.4);
    }
  };


  // ---------- shared ----------
  var LOGO = [500, 420], TIP = [500, 655], SPLASH_Y = 840;
  var BASE = (function () { var s = document.currentScript && document.currentScript.src; return s ? s.replace(/[^\/]*$/, '') : ''; })();
  function tube(ctx, p, outer, inner, cOuter, cInner, frac) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    p.trace(ctx, frac); ctx.strokeStyle = cOuter; ctx.lineWidth = outer; ctx.stroke();
    p.trace(ctx, frac); ctx.strokeStyle = cInner; ctx.lineWidth = inner; ctx.stroke();
  }
  // a picture cut out with soft round edges, so it sits on the dark background like the old drawings did
  // c: crop centre (fractions of the picture), side: crop side (fraction of the picture's height)
  function cutout(img, c, side, feather) {
    var N = 640, cv = document.createElement('canvas'); cv.width = cv.height = N;
    var x = cv.getContext('2d'), sh = img.naturalHeight*side, sx = img.naturalWidth*c[0] - sh/2, sy = img.naturalHeight*c[1] - sh/2;
    x.drawImage(img, sx, sy, sh, sh, 0, 0, N, N);
    x.globalCompositeOperation = 'destination-in';
    var gr = x.createRadialGradient(N/2, N/2, N*.5*feather, N/2, N/2, N*.5);
    gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, N, N);
    return cv;
  }
  var PICS = {}, PIC_SRC = { heart: 'intro/heart.jpg', kidney: 'intro/kidney.jpg', glom: 'intro/glom.jpg', vessel: 'intro/vessel.jpg', echo: 'intro/echo.jpg', egfr: 'intro/egfr.jpg', cbc: 'intro/cbc.jpg' };
  var CUT = {}, CUT_SPEC = { heart: ['heart', [.47, .5], 1.0, .55], kidney: ['kidney', [.8, .52], .98, .6], glom: ['glom', [.46, .5], 1.0, .62], rbc: ['cbc', [.5, .47], .5, .72] };
  function loadPics(done) {
    var names = Object.keys(PIC_SRC), left = names.length;
    names.forEach(function (n) {
      var im = new Image(); PICS[n] = im;
      im.onload = im.onerror = function () { if (--left === 0) done(); };
      im.src = BASE + PIC_SRC[n];
    });
  }
  function cut(name) {
    if (!CUT[name]) { var sp = CUT_SPEC[name], im = PICS[sp[0]]; if (!im || !im.naturalWidth) return null; CUT[name] = cutout(im, sp[1], sp[2], sp[3]); }
    return CUT[name];
  }
  function pic(ctx, name, x, y, size, alpha) {
    var c = cut(name); if (!c || alpha <= 0) return;
    ctx.save(); ctx.globalAlpha *= alpha; ctx.drawImage(c, x - size/2, y - size/2, size, size); ctx.restore();
  }


  // ----- realistic vessels: textured from the vessel picture, shaded as a tube, rim-lit in blue like the photos -----
  var PAT = {};
  function pattern(ctx, name, scale) {
    var key = name + scale; if (PAT[key]) return PAT[key];
    var im = PICS[name]; if (!im || !im.naturalWidth) return null;
    var c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth*scale); c.height = Math.round(im.naturalHeight*scale);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    return (PAT[key] = ctx.createPattern(c, 'repeat'));
  }
  function vessel(ctx, p, w, frac, kind) {
    var art = kind !== 'tubule';
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // soft shadow + blue rim light
    p.trace(ctx, frac); ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = w + 14; ctx.stroke();
    p.trace(ctx, frac); ctx.strokeStyle = art ? 'rgba(120,175,255,.55)' : 'rgba(150,195,255,.6)'; ctx.lineWidth = w + 5; ctx.stroke();
    // wall texture
    var pt = pattern(ctx, art ? 'vessel' : 'glom', art ? .35 : .3);
    p.trace(ctx, frac); ctx.strokeStyle = art ? '#5a0f1f' : 'rgba(18,32,56,.95)'; ctx.lineWidth = w; ctx.stroke();
    if (pt) { ctx.globalAlpha = art ? .85 : .45; p.trace(ctx, frac); ctx.strokeStyle = pt; ctx.lineWidth = w; ctx.stroke(); ctx.globalAlpha = 1; }
    // colour grade + cylinder shading: dark edges, lit core
    p.trace(ctx, frac); ctx.strokeStyle = art ? 'rgba(150,15,40,.38)' : 'rgba(40,70,120,.35)'; ctx.lineWidth = w; ctx.stroke();
    p.trace(ctx, frac); ctx.strokeStyle = art ? 'rgba(255,110,125,.16)' : 'rgba(190,220,255,.10)'; ctx.lineWidth = w*.5; ctx.stroke();
    // specular streak along the upper side
    p.traceOffset(ctx, -w*.24, frac); ctx.strokeStyle = art ? 'rgba(255,215,222,.32)' : 'rgba(220,235,255,.35)'; ctx.lineWidth = Math.max(1.2, w*.1); ctx.stroke();
    ctx.restore();
  }
  // real red blood cells (from the CBC picture) travelling along a vessel
  function cells(ctx, p, t, t0, n, speed, size) {
    if (t < t0) return; var travelled = (t - t0)*speed, c = cut('rbc'); if (!c) return;
    for (var i = 0; i < n; i++) {
      var u = ((travelled/p.len) + i/n) % 1; if (u*p.len > travelled) continue;
      var q = p.at(u), ang = p.tangent(u) + Math.sin(i*1.7 + t*.003)*.5, s = size*(.8 + .3*((i*37) % 10)/10);
      ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(ang); ctx.scale(1, .75 + .25*Math.sin(i + t*.004)); ctx.drawImage(c, -s/2, -s/2, s, s); ctx.restore();
    }
  }

  // ---------- story 1: heart -> aorta -> renal artery -> kidney -> glomerulus -> drop -> logo ----------
  var HEART_A = [500, 420, 400], HEART_B = [285, 300, 200];   // x, y, size
  var arteryPath = path([['M', 300, 245], ['C', 296, 140, 420, 125, 420, 235], ['L', 420, 470], ['C', 500, 470, 560, 470, 625, 470]]);
  var aortaDown = path([['M', 420, 470], ['L', 420, 900]]);
  var KC = [745, 470], KS = 360;
  var GC = [500, 320], GR = 170;
  var tubule = path([['M', 620, 440], ['C', 660, 490, 690, 545, 625, 578], ['C', 560, 610, 500, 592, 500, 655]]);
  var T = { ab0: 2600, ab1: 3400, flow: 3300, bc0: 5100, bc1: 5900, filt: 5700, drop0: 7500, fall0: 8200, fall1: 8600, logo: 8650, out: 12600, end: 13300 };
  var CAPS = [
    [300, 3000, 'Every heartbeat sends about <b>a fifth of your blood</b> to the kidneys.'],
    [3200, 5100, 'It arrives through the renal artery\u2026'],
    [5600, 7700, '\u2026where about <b>a million filters</b> in each kidney clean it.'],
    [7900, 8900, 'What the body doesn\u2019t need leaves as <i>urine</i>.']
  ];

  function drawHeartPic(ctx, x, y, size, b, alpha) {
    var halo = ctx.createRadialGradient(x, y, 10, x, y, size*.6);
    halo.addColorStop(0, 'rgba(255,77,106,' + ((.12 + .25*b)*alpha) + ')'); halo.addColorStop(1, 'rgba(255,77,106,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, size*.6, 0, 7); ctx.fill();
    pic(ctx, 'heart', x, y, size*(1 + .06*b), alpha);
    if (b > .05) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; pic(ctx, 'heart', x, y, size*(1 + .06*b), alpha*.35*b); ctx.restore(); }
  }

  function sceneHeartECG(ctx, t) {
    var a = 1 - prog(t, T.ab0, T.ab0 + 500); if (a <= 0) return;
    ctx.save(); ctx.globalAlpha = a;
    var x0 = 170, x1 = 830, span = T.ab0, now = Math.min(t, span);
    ctx.beginPath();
    for (var s = 0; s <= now; s += 8) { var x = x0 + (x1 - x0)*s/span, y = 820 + ecg(s); s === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(255,138,154,.25)'; ctx.lineWidth = 9; ctx.stroke();
    ctx.strokeStyle = '#ff8a9a'; ctx.lineWidth = 2.6; ctx.stroke();
    dot(ctx, x0 + (x1 - x0)*now/span, 820 + ecg(now), 4, '#fff', 'rgba(255,138,154,.35)');
    ctx.restore();
  }

  // ---------- story 1b: "blood stream" -- no tubes; a river of real red cells pulses from the heart into the kidney ----------
  var streamPath = path([['M', 330, 300], ['C', 380, 480, 530, 320, 650, 468]]);
  var BLUR = {};
  function blurred(px) {
    if (BLUR[px]) return BLUR[px]; var c = cut('rbc'); if (!c) return null;
    var o = document.createElement('canvas'); o.width = o.height = 160; var x = o.getContext('2d');
    try { x.filter = 'blur(' + px + 'px)'; } catch (e) {}
    x.drawImage(c, 16, 16, 128, 128); return (BLUR[px] = o);
  }
  function pushes(t) { var s = 0; for (var b = BEAT0; b <= t; b += PERIOD) s += clamp((t - b)/260); return s; }
  function sceneStream(ctx, t) {
    var m = ease(prog(t, T.ab0, T.ab1));
    var hx = HEART_A[0] + (HEART_B[0] - HEART_A[0])*m, hy = HEART_A[1] + (HEART_B[1] - 40 - HEART_A[1])*m, hs = HEART_A[2] + (230 - HEART_A[2])*m;
    var z = ease(prog(t, T.bc0, T.bc1)), fade = 1 - z; if (fade <= 0) return;
    ctx.save(); ctx.globalAlpha = fade;
    ctx.translate(KC[0], KC[1]); ctx.scale(1 + 3.2*z, 1 + 3.2*z); ctx.translate(-KC[0], -KC[1]);
    var open = prog(t, T.ab0 + 200, T.ab1 + 200), reach = ease(prog(t, T.ab1 - 200, T.flow + 1100)), b = beat(t);
    if (open > 0) {
      ctx.globalAlpha = fade*open;
      var glow = prog(t, T.flow + 600, T.bc0);
      var kh = ctx.createRadialGradient(KC[0], KC[1], 20, KC[0], KC[1], 250);
      kh.addColorStop(0, 'rgba(255,80,105,' + (.04 + .18*glow) + ')'); kh.addColorStop(1, 'rgba(255,80,105,0)');
      ctx.fillStyle = kh; ctx.beginPath(); ctx.arc(KC[0], KC[1], 250, 0, 7); ctx.fill();
      pic(ctx, 'kidney', KC[0], KC[1], KS, 1);
      if (glow > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; pic(ctx, 'kidney', KC[0], KC[1], KS, .32*glow*(.55 + .45*b)); ctx.restore(); }
      // soft light of the stream itself
      if (reach > 0) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
        [[70, .035], [34, .06], [12, .08]].forEach(function (w) {
          streamPath.trace(ctx, reach); ctx.strokeStyle = 'rgba(255,60,90,' + (w[1]*(1 + .8*b)) + ')'; ctx.lineWidth = w[0]; ctx.stroke();
        });
        ctx.restore();
      }
      // the cells: three depth layers, surging on every beat
      var travel = (t - T.ab1)*.00012 + pushes(t)*.05;
      var layers = [[34, 9, .35, 3], [40, 15, .8, 0], [12, 30, .9, 4]];
      layers.forEach(function (L, li) {
        var sprite = L[3] ? blurred(L[3]) : cut('rbc'); if (!sprite) return;
        for (var i = 0; i < L[0]; i++) {
          var seed = (i*7919 + li*104729) % 997 / 997;
          var u = (seed + travel*(.85 + .3*li)) % 1; if (u > reach) continue;
          var q = streamPath.at(u), ang = streamPath.tangent(u), spread = (14 + 16*Math.sin(Math.PI*u))*(li === 2 ? 1.6 : 1);
          var off = (((i*37 + li*11) % 21)/10 - 1)*spread, nx = -Math.sin(ang), ny = Math.cos(ang);
          var x = q[0] + nx*off, y = q[1] + ny*off, s = L[1]*(.8 + .4*((i*13) % 10)/10)*(1 + .25*Math.sin(Math.PI*u));
          var a = L[2]*clamp(u*12)*(1 - prog(u, .86, 1));
          ctx.save(); ctx.globalAlpha = fade*open*a; ctx.translate(x, y); ctx.rotate(ang + i*1.3 + t*.002*(li - 1)); ctx.scale(1, .7 + .3*Math.sin(i + t*.003));
          ctx.drawImage(sprite, -s/2, -s/2, s, s); ctx.restore();
        }
      });
      ctx.globalAlpha = fade*prog(t, T.ab1, T.ab1 + 500)*.9;
      ctx.fillStyle = '#a9c3dd'; ctx.font = '600 21px -apple-system, Segoe UI, sans-serif';
      ctx.fillText('Heart', 200, 420); ctx.fillText('Kidney', 712, 680);
    }
    ctx.globalAlpha = fade;
    drawHeartPic(ctx, hx, hy, hs, b, 1);
    // a red flush leaving the heart on each beat
    if (open > 0 && b > .05) { var ex = streamPath.at(.03); var fl = ctx.createRadialGradient(ex[0], ex[1], 0, ex[0], ex[1], 70); fl.addColorStop(0, 'rgba(255,90,110,' + .35*b*open + ')'); fl.addColorStop(1, 'rgba(255,90,110,0)'); ctx.fillStyle = fl; ctx.beginPath(); ctx.arc(ex[0], ex[1], 70, 0, 7); ctx.fill(); }
    ctx.restore();
  }

  function sceneGlom(ctx, t) {
    var zin = ease(prog(t, T.bc0, T.bc1)), a = zin*(1 - prog(t, T.fall0, T.fall1 + 100)); if (a <= 0) return;
    ctx.save(); ctx.globalAlpha = a;
    var cx = KC[0] + (GC[0] - KC[0])*zin, cy = KC[1] + (GC[1] - KC[1])*zin, sc = .35 + .65*zin;
    ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.translate(-GC[0], -GC[1]);
    var b = beat(t);
    vessel(ctx, tubule, 26, 1, 'tubule');
    pic(ctx, 'glom', GC[0], GC[1], GR*2.3*(1 + .02*b), 1);
    ctx.beginPath(); ctx.arc(GC[0], GC[1], GR, 0, 7); ctx.strokeStyle = 'rgba(143,208,255,.28)'; ctx.lineWidth = 2; ctx.stroke();
    if (t > T.filt) {
      var N = 40, LIFE = 2300, pole = [620, 440];
      for (var f = 0; f < N; f++) {
        var start = T.filt + f*(LIFE/N)*1.4, age = t - start; if (age < 0) continue;
        var u = (age % LIFE)/LIFE, ang = (f*2.399) % (Math.PI*2), rr = 40 + (f*37 % 90), x, y;
        var sx = GC[0] + rr*Math.cos(ang), sy = GC[1] + rr*Math.sin(ang);
        if (u < .45) { var v = ease(u/.45); x = sx + (pole[0] - sx)*v; y = sy + (pole[1] - sy)*v; }
        else { var w = tubule.at((u - .45)/.55); x = w[0]; y = w[1]; }
        bead(ctx, x, y, 2.6);
      }
    }
    ctx.globalAlpha = a*prog(t, T.bc1, T.bc1 + 500)*.9;
    ctx.fillStyle = '#a9c3dd'; ctx.font = '600 21px -apple-system, Segoe UI, sans-serif';
    ctx.fillText('Glomerulus', 680, 300); ctx.fillText('Tubule', 655, 610);
    ctx.globalAlpha = a;
    if (t > T.drop0 && t < T.fall0) { var gr = ease(prog(t, T.drop0, T.fall0)), rad = 3 + 13*gr; drop(ctx, TIP[0], TIP[1] + rad*1.1, rad); }
    ctx.restore();
  }

  function bead(ctx, x, y, r) {
    var gr = ctx.createRadialGradient(x - r*.3, y - r*.3, 0, x, y, r*1.2);
    gr.addColorStop(0, 'rgba(255,250,225,.95)'); gr.addColorStop(.5, 'rgba(240,195,90,.8)'); gr.addColorStop(1, 'rgba(160,105,25,.0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r*1.2, 0, 7); ctx.fill();
  }
  function sceneDropLogo(ctx, t) {
    if (t >= T.fall0 && t < T.fall1) {
      var p = prog(t, T.fall0, T.fall1), y = TIP[1] + 17 + (SPLASH_Y - TIP[1] - 17)*p*p;
      ctx.save(); ctx.translate(TIP[0], y); ctx.scale(1 - .12*p, 1 + .22*p); drop(ctx, 0, 0, 16); ctx.restore();
    }
    if (t >= T.fall1 && t < T.fall1 + 1500) {
      var s = prog(t, T.fall1, T.fall1 + 1500), el = (t - T.fall1)/1000;
      ctx.save();
      for (var i = 0; i < 3; i++) {
        var q = clamp(s*1.25 - i*.2); if (q <= 0) continue;
        ctx.globalAlpha = (1 - q)*.7; ctx.strokeStyle = i ? 'rgba(235,225,200,.8)' : 'rgba(255,220,140,.9)'; ctx.lineWidth = 1.6 - i*.3;
        ctx.beginPath(); ctx.ellipse(TIP[0], SPLASH_Y, 20 + 260*q, 5 + 42*q, 0, 0, 7); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (var k = 0; k < 9 && el < .75; k++) {
        var ang = -Math.PI/2 + (k - 4)*.3, v = 300 + (k % 3)*70;
        var dx = Math.cos(ang)*v*el, dy = Math.sin(ang)*v*el + 900*el*el;
        if (dy > 6) continue;
        drop(ctx, TIP[0] + dx, SPLASH_Y + dy, 3.2 - (k % 3)*.6);
      }
      ctx.restore();
    }
    if (t >= T.logo) drawLogo(ctx, t, T.logo);
  }

  // ---------- story 2: your pictures spiral into one point, MEDVORA comes out ----------
  var TILES = [['echo', 'center'], ['egfr', 'center'], ['cbc', 'center'], ['glom', '45% 50%'], ['heart', '47% 50%'], ['vessel', '55% 45%'], ['kidney', '80% 52%'], ['echo', 'center']];
  var NT = 7;
  var D = { link0: 1500, conv0: 2300, logo: 4300, out: 8900, end: 9600 };
  var CAPS_D = [
    [200, 2200, 'Heart, kidneys, blood\u2026 every result in a different place.'],
    [2300, 4250, 'MEDVORA pulls them together\u2026'],
    [4300, 6200, '\u2026into <em>one screen</em>.']
  ];
  function tileHome(i, vis) {
    var a = -Math.PI/2 + (i + .5)/NT*Math.PI*2, bx = Math.cos(a)*vis.rx, by = Math.sin(a)*vis.ry + 40;
    return { a0: Math.atan2(by, bx), r0: Math.hypot(bx, by) };
  }
  function spiral(h, e) { var a = h.a0 + 1.9*e, r = h.r0*(1 - e); return [LOGO[0] + Math.cos(a)*r, LOGO[1] + Math.sin(a)*r]; }
  function tileState(i, t, vis) {
    var h = tileHome(i, vis), e = ease(prog(t, D.conv0 + i*90, D.conv0 + i*90 + 1350)), drift = 1 - e, p = spiral(h, e);
    var appear = ease(prog(t, 150 + i*150, 700 + i*150));
    return { x: p[0] + drift*10*Math.sin(t*.0012 + i), y: p[1] + drift*8*Math.cos(t*.001 + i*1.7), e: e, h: h,
             op: appear*(1 - prog(e, .6, .92)), sc: (.8 + .2*appear)*(1 - .8*e), rot: drift*((i % 2 ? 1 : -1)*(3 + i % 3)) };
  }
  function sceneData(ctx, t, vis) {
    var lk = prog(t, D.link0, D.conv0 + 300);
    for (var i = 0; i < NT; i++) {
      var c = tileState(i, t, vis);
      if (lk > 0 && c.e < .95) {
        ctx.globalAlpha = .45*(1 - c.e); ctx.strokeStyle = '#5cb8ff'; ctx.lineWidth = 1.4; ctx.setLineDash([3, 6]);
        ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.x + (LOGO[0] - c.x)*lk, c.y + (LOGO[1] - c.y)*lk); ctx.stroke(); ctx.setLineDash([]);
        var pu = (t*.0009 + i*.13) % 1; ctx.globalAlpha = .8*(1 - c.e)*lk;
        dot(ctx, c.x + (LOGO[0] - c.x)*pu*lk, c.y + (LOGO[1] - c.y)*pu*lk, 3, '#cfeaff', 'rgba(92,184,255,.3)');
      }
      if (c.e > 0 && c.e < 1) {
        ctx.globalAlpha = 1; ctx.beginPath();
        for (var k = 0; k <= 16; k++) { var sp = spiral(c.h, Math.max(0, c.e - .25 + .25*k/16)); k ? ctx.lineTo(sp[0], sp[1]) : ctx.moveTo(sp[0], sp[1]); }
        ctx.strokeStyle = 'rgba(255,110,130,' + (.6*Math.sin(Math.PI*c.e)) + ')'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.stroke();
        ctx.globalAlpha = clamp(c.e*3);
        dot(ctx, c.x, c.y, 4.5, '#ffe1e6', 'rgba(255,90,110,.35)');
      }
    }
    ctx.globalAlpha = 1;
    var bu = prog(t, D.logo - 250, D.logo + 600);
    if (bu > 0 && bu < 1) {
      var hb = ctx.createRadialGradient(LOGO[0], LOGO[1], 0, LOGO[0], LOGO[1], 60 + 260*bu);
      hb.addColorStop(0, 'rgba(220,240,255,' + .55*(1 - bu) + ')'); hb.addColorStop(1, 'rgba(92,184,255,0)');
      ctx.fillStyle = hb; ctx.beginPath(); ctx.arc(LOGO[0], LOGO[1], 60 + 260*bu, 0, 7); ctx.fill();
    }
    if (t >= D.logo) drawLogo(ctx, t, D.logo);
  }

  // ---------- player ----------
  function soundEvents(kind) {
    var ev = [], k, b;
    if (kind === 'data') {
      for (k = 0; k < NT; k++) ev.push([150 + k*150, 'tick']);
      ev.push([D.conv0 + 100, 'whoosh', 1.9]);
      ev.push([D.logo - 120, 'beat', .8]);
      ev.push([D.logo + 150, 'chime']);
    } else {
      for (b = BEAT0; b < T.fall0 - 200; b += PERIOD) ev.push([b, 'beat', b > T.bc1 ? .45 : b > T.bc0 ? .7 : 1]);
      ev.push([T.bc0, 'whoosh', .8]);
      ev.push([T.fall0, 'drip']);
      ev.push([T.fall1, 'plop']);
      ev.push([T.logo + 250, 'chime']);
    }
    return ev;
  }

  function play(kind, withSound) {
    if (document.querySelector('.mv-intro')) return;
    kind = kind === 'data' ? 'data' : 'stream';  // the old 'vessels' version was removed; every heart-to-kidney request plays the blood stream
    var TL = kind === 'data' ? D : T, CP = kind === 'data' ? CAPS_D : kind === 'stream' ? CAPS.map(function (c, i) { return i === 1 ? [c[0], c[1], 'With every beat, it flows to the kidneys\u2026'] : c; }) : CAPS;
    var root = document.createElement('div');
    root.className = 'mv-intro';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', kind === 'data'
      ? 'MEDVORA intro: pictures of the heart, kidney and blood spiral together into one point and the MEDVORA logo appears'
      : 'MEDVORA intro: the heart pumps blood to the kidney, the glomerulus filters it, and a drop of urine becomes the MEDVORA logo');
    root.innerHTML =
      '<canvas aria-hidden="true"></canvas>' +
      (kind === 'data' ? '<div class="mv-cards">' + TILES.slice(0, NT).map(function (p) { return '<div class="mv-tile" aria-hidden="true"><img alt="" src="' + BASE + PIC_SRC[p[0]] + '" style="object-position:' + p[1] + '"></div>'; }).join('') + '</div>' : '') +
      '<p class="mv-cap" aria-live="polite"></p>' +
      '<div class="mv-brand"><div class="mv-word">MEDVORA</div><div class="mv-tag">The whole patient. One screen.</div>' +
      '<ul class="mv-spec"><li class="now">Nephrology <span>Now</span></li><li style="transition-delay:.25s">Cardiology <span>Next</span></li><li style="transition-delay:.4s">Hematology <span>Next</span></li><li style="transition-delay:.55s">Primary care <span>Next</span></li></ul></div>' +
      '<button class="mv-sound" type="button" aria-pressed="false"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path class="w" d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg><span>Sound on</span></button>' +
      '<button class="mv-skip" type="button">Skip intro</button>';
    document.body.prepend(root);
    document.documentElement.classList.add('mv-lock');
    var cv = root.querySelector('canvas'), ctx = cv.getContext('2d'), cap = root.querySelector('.mv-cap'), brand = root.querySelector('.mv-brand');
    var tiles = [].slice.call(root.querySelectorAll('.mv-tile'));
    var W, H, S, OX, OY, DPR, VIS, CS, raf, t0 = null, capIdx = -1, done = false;

    var sbtn = root.querySelector('.mv-sound'), out = null, scheduled = false, muted = true;
    function curT() { return t0 === null ? 0 : performance.now() - t0; }
    function setSoundUI() { sbtn.setAttribute('aria-pressed', String(!muted)); sbtn.querySelector('span').textContent = muted ? 'Sound on' : 'Sound off'; sbtn.classList.toggle('live', !muted); }
    function schedule() {
      if (scheduled || t0 === null || !out) return;
      scheduled = true; var tc = curT(), base = AC.currentTime + .03 - tc/1000;
      soundEvents(kind).forEach(function (e) { if (e[0] >= tc - 20) SFX[e[1]](out, Math.max(AC.currentTime + .01, base + e[0]/1000), e[2]); });
    }
    function soundOn() {
      if (!audioCtx()) { sbtn.hidden = true; return; }
      if (!out) { out = AC.createGain(); out.gain.value = .85; out.connect(AC.destination); }
      out.gain.cancelScheduledValues(AC.currentTime); out.gain.setValueAtTime(.85, AC.currentTime);
      muted = false; setSoundUI(); schedule();
    }
    function soundOff() { if (out) out.gain.setTargetAtTime(0, AC.currentTime, .05); muted = true; setSoundUI(); }
    sbtn.addEventListener('click', function () { muted ? soundOn() : soundOff(); });
    if (withSound) soundOn();

    function size() {
      DPR = Math.min(window.devicePixelRatio || 1, 2); W = root.clientWidth; H = root.clientHeight;
      cv.width = Math.round(W*DPR); cv.height = Math.round(H*DPR);
      S = Math.min(W/770, H/960); OX = W/2 - 500*S; OY = H/2 - 470*S;
      brand.style.top = (OY + (LOGO[1] + 150)*S) + 'px';
      var vw = W/S, vh = H/S;
      VIS = { rx: Math.min(vw*.36, 390), ry: Math.min(vh*.3, 420) };
      CS = Math.max(.62, Math.min(1.15, S*1.2));
    }
    size(); window.addEventListener('resize', size);

    function finish() {
      if (done) return; done = true; markSeen();
      if (out) { try { out.gain.setTargetAtTime(0, AC.currentTime, .12); var o2 = out; setTimeout(function () { o2.disconnect(); }, 900); } catch (e) {} }
      root.classList.add('out'); document.documentElement.classList.remove('mv-lock');
      setTimeout(function () { cancelAnimationFrame(raf); window.removeEventListener('resize', size); root.remove(); }, 750);
    }
    root.querySelector('.mv-skip').addEventListener('click', finish);
    root.addEventListener('keydown', function (e) { if (e.key === 'Escape') finish(); });
    try { root.querySelector('.mv-skip').focus({ preventScroll: true }); } catch (e) {}

    function frame(now) {
      if (t0 === null) { t0 = now; schedule(); }
      var t = now - t0;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#05070b'; ctx.fillRect(0, 0, cv.width, cv.height);
      var warm = kind === 'data' ? 0 : 1 - prog(t, T.bc0, T.bc1), bgx = cv.width/2, bgy = cv.height*.45;
      var bg = ctx.createRadialGradient(bgx, bgy, 0, bgx, bgy, Math.max(cv.width, cv.height)*.7);
      bg.addColorStop(0, 'rgba(' + Math.round(92 + 120*warm) + ',' + Math.round(60 + 40*(1-warm)) + ',' + Math.round(120 + 100*(1-warm)) + ',.10)');
      bg.addColorStop(1, 'rgba(5,7,11,0)');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.setTransform(DPR*S, 0, 0, DPR*S, DPR*OX, DPR*OY);
      if (kind === 'data') {
        sceneData(ctx, t, VIS);
        for (var c = 0; c < NT; c++) {
          var st = tileState(c, t, VIS), el = tiles[c];
          el.style.opacity = st.op.toFixed(3);
          el.style.transform = 'translate(' + (OX + st.x*S).toFixed(1) + 'px,' + (OY + st.y*S).toFixed(1) + 'px) translate(-50%,-50%) scale(' + (CS*st.sc).toFixed(3) + ') rotate(' + st.rot.toFixed(1) + 'deg)';
        }
      } else {
        sceneHeartECG(ctx, t); sceneStream(ctx, t); sceneGlom(ctx, t); sceneDropLogo(ctx, t);
      }
      var ci = -1; for (var i = 0; i < CP.length; i++) if (t >= CP[i][0] && t < CP[i][1]) ci = i;
      if (ci !== capIdx) { capIdx = ci; if (ci < 0) cap.classList.remove('on'); else { cap.innerHTML = CP[ci][2]; cap.classList.add('on'); } }
      if (t > TL.logo + 900) brand.classList.add('on');
      if (t > TL.out) finish();
      if (!done || t < TL.end) raf = requestAnimationFrame(frame);
    }
    // wait for the pictures (at most 2 s) so the opening isn't blank
    var started = false;
    function start() { if (started) return; started = true; raf = requestAnimationFrame(frame); }
    if (PICS.heart && PICS.heart.complete && PICS.kidney.complete && PICS.glom.complete) start();
    else { loadPics(start); setTimeout(start, 2000); }
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-replay-intro]');
    if (b) { e.preventDefault(); window.scrollTo(0, 0); play(b.getAttribute('data-replay-intro'), true); }
  });
  window.medvoraIntro = play;

  loadPics(function () {});

  // Autoplay once per browser session (silent until the visitor taps Sound on). #intro-data / #intro-kidney force a story.
  var forced = location.hash === '#intro-data' ? 'data' : location.hash === '#intro-stream' ? 'stream' : location.hash === '#intro-kidney' || location.hash === '#intro' ? 'kidney' : null;
  if (forced || (!reduce && !seen())) {
    var go = function () { play(forced || 'kidney'); };
    if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
  }
})();
