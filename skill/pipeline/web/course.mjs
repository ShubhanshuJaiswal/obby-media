// Pure course builder: turns a stage spec into platforms, a timed character path, sound events and captions.
// Used by the renderer (scene.html) and by node scripts (audio, narration timing). No three.js here.

export const THEMES = {
  lava:  { hazard: 'lava',  hazardY: -4, sky: ['#2a7bff', '#8fc6ff', '#ffb38a', '#ff6a3d'], fog: '#ffa880', fogNear: 40, fogFar: 120,
           pal: ['#3ecbff', '#ff4fd8', '#9dff3e', '#b06bff', '#ff8a3d'], splash: ['#ff5a1a', '#ffd23a'], scenery: 'cubes', light: 2.4, hemi: ['#cfe8ff', '#ff6a2a'], particles: null },
  ice:   { hazard: 'water', hazardY: -4, sky: ['#5aa9ff', '#bfe3ff', '#eaf6ff', '#ffffff'], fog: '#e6f3ff', fogNear: 35, fogFar: 110,
           pal: ['#7fd8ff', '#ffffff', '#9fb7ff', '#5ee6d0', '#c7a6ff'], splash: ['#bfe9ff', '#ffffff'], scenery: 'icebergs', light: 2.2, hemi: ['#ffffff', '#6aa6d8'], particles: 'snow' },
  neon:  { hazard: 'grid',  hazardY: -5, sky: ['#05010f', '#1b0640', '#4a0d6e', '#ff2fa0'], fog: '#2a0a45', fogNear: 30, fogFar: 100,
           pal: ['#00f0ff', '#ff2fd6', '#b6ff00', '#ffe600', '#7a5cff'], splash: ['#ff2fd6', '#00f0ff'], scenery: 'neonPillars', light: 1.2, hemi: ['#8a6cff', '#ff2fa0'], particles: null, glow: true },
  candy: { hazard: 'goo',   hazardY: -4, sky: ['#ff8fd0', '#ffc2e6', '#fff0f8', '#ffe1a8'], fog: '#ffd9ee', fogNear: 35, fogFar: 110,
           pal: ['#ff6fb5', '#7ee8fa', '#fff275', '#b28dff', '#8affc1'], splash: ['#ff4fa3', '#ffffff'], scenery: 'lollipops', light: 2.3, hemi: ['#fff0fa', '#ff8fd0'], particles: null },
  space: { hazard: 'void',  hazardY: -14, sky: ['#000008', '#0a0730', '#24104f', '#3b1a6b'], fog: '#120a2a', fogNear: 45, fogFar: 140,
           pal: ['#9ae6ff', '#ffd166', '#ef476f', '#c2f970', '#a78bfa'], splash: ['#ffffff', '#a78bfa'], scenery: 'planets', light: 2.0, hemi: ['#c9d6ff', '#3b1a6b'], particles: 'stars' },
  xmas:  { hazard: 'water', hazardY: -4, sky: ['#0b1a3a', '#1d3b78', '#4a6fb0', '#a9c4ef'], fog: '#2b4a80', fogNear: 35, fogFar: 110,
           pal: ['#e63946', '#2a9d8f', '#ffffff', '#f4d35e', '#43aa8b'], splash: ['#cfe9ff', '#ffffff'], scenery: 'pines', light: 1.9, hemi: ['#dbe8ff', '#1d3b78'], particles: 'snow' },
};

export function rng(seed) { let s = (seed >>> 0) % 2147483647 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const lerp = (a, b, s) => a + (b - a) * s;
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);

export function buildCourse(spec) {
  const R = rng(spec.seed || 1);
  const rr = (a, b) => a + (b - a) * R();
  const theme = THEMES[spec.theme] || THEMES.lava;
  const pal = theme.pal;
  let palI = Math.floor(R() * pal.length);
  const nextColor = () => pal[(palI++) % pal.length];
  const hazardY = theme.hazardY;

  const plats = [];      // {x,y,z,sx,sz,kind,color, motion?, vanish?:[[t0,t1]], breakAt?, deco?}
  const segs = [];       // {type, from, to, d, h, t0, t1, plat, off}
  const events = [];     // {t, kind}
  const marks = [];      // per obstacle {type, start, end, fails:[t], label}
  const spinners = [];   // {plat, needs:[t]} -> phase solved later
  let P = [0, 0, 2.2];   // character position (feet)
  let t = 0;
  let fails = 0;
  const failTimes = [];

  const addPlat = (o) => { plats.push({ kind: 'solid', color: nextColor(), ...o }); return plats.length - 1; };
  const push = (s) => { s.t0 = t; s.t1 = t + s.d; segs.push(s); t += s.d; if (s.to) P = s.to.slice(); };
  const run = (to, speed = 5.6) => { const d = Math.max(0.12, dist(P, to) / speed); for (let k = 0.05; k < d - 0.05; k += 0.17) events.push({ t: t + k, kind: 'step' }); push({ type: 'run', from: P.slice(), to: to.slice(), d }); };
  const jump = (to, h, d) => {
    const L = dist(P, to); d = d || Math.max(0.5, 0.5 + L * 0.055); h = h || Math.max(1.3, 1.0 + L * 0.12 + Math.max(0, to[1] - P[1]));
    events.push({ t, kind: 'jump' }); push({ type: 'jump', from: P.slice(), to: to.slice(), d, h }); events.push({ t, kind: 'land' });
  };
  const hold = (type, d) => push({ type, from: P.slice(), to: P.slice(), d });
  const ride = (plat, off, d) => push({ type: 'ride', plat, off, d, from: P.slice(), to: null });
  const fall = (drift = [0, 0, -1.2], spin = 1) => {
    events.push({ t, kind: 'fall' });
    const P0 = P.slice();
    const to = [P[0] + drift[0], hazardY - 1.5, P[2] + drift[2]];
    push({ type: 'fall', from: P.slice(), to, d: 1.05, spin });
    events.push({ t: t - 0.12, kind: 'splash' }); fails++; failTimes.push(t - 0.12);
    marks.length && marks[marks.length - 1].fails.push(t - 0.12);
    push({ type: 'dead', from: P0, to: P0, d: 0.45 });
  };
  const respawn = (at) => { P = at.slice(); events.push({ t, kind: 'respawn' }); push({ type: 'spawn', from: P.slice(), to: P.slice(), d: 0.55 }); };
  const cur = () => plats[plats.length - 1];
  const farEdge = (p) => p.z - p.sz / 2;
  const nearEdge = (p) => p.z + p.sz / 2;

  // spawn platform
  addPlat({ x: 0, y: 0, z: 0, sx: 6, sz: 6, kind: 'spawn' });

  // ---------- obstacle builders ----------
  // each: build geometry, then attempt(ok). ok=false must end with a fall.
  const B = {};

  B.gap = (o) => {
    const c = cur(); const s = rr(2.2, 3.1); const L = rr(3.6, 5.2) * (o.wide ? 1.25 : 1);
    const nx = Math.max(-4, Math.min(4, c.x + rr(-1.8, 1.8))), ny = c.y + rr(-0.4, 0.9);
    const nz = farEdge(c) - L - s / 2;
    addPlat({ x: nx, y: ny, z: nz, sx: s, sz: s });
    const start = [c.x + (nx - c.x) * 0.2, c.y, farEdge(c) + 0.45];
    const land = [nx, ny, nz + s / 2 - 0.55];
    return {
      attempt(ok) {
        run(start);
        if (ok) { jump(land); if (o.nearMiss) { P = [land[0], land[1], nz + s / 2 - 0.15]; segs[segs.length - 1].to = P.slice(); hold('wobble', 1.6); } }
        else { jump([lerp(start[0], nx, 0.85), ny - 0.6, nz + s / 2 + 0.6], undefined, 0.75); fall([0.2, 0, -0.6]); }
      }, end() { run([nx, ny, nz - s / 2 + 0.6]); },
    };
  };

  B.beam = (o) => {
    const c = cur(); const L = rr(6, 8.5); const gap = rr(2.2, 3);
    const bx = c.x + rr(-1, 1), by = c.y + rr(-0.2, 0.4), bz = farEdge(c) - gap - L / 2;
    addPlat({ x: bx, y: by, z: bz, sx: 0.7, sz: L, kind: 'beam' });
    const s = 2.8, gap2 = rr(2.2, 3), nz = bz - L / 2 - gap2 - s / 2, nx = bx + rr(-1, 1), ny = by + rr(-0.2, 0.5);
    addPlat({ x: nx, y: ny, z: nz, sx: s, sz: s });
    return {
      attempt(ok) {
        run([c.x + (bx - c.x) * 0.3, c.y, farEdge(c) + 0.4]);
        jump([bx, by, bz + L / 2 - 0.4]);
        run([bx, by, bz + 0.3], 3.6);
        if (!ok) { hold('wobble', 1.2); fall([1.6, 0, -0.3]); return; }
        if (o.nearMiss) hold('wobble', 1.5);
        run([bx, by, bz - L / 2 + 0.4], 3.6);
        jump([nx, ny, nz + s / 2 - 0.5]);
      }, end() { run([nx, ny, nz - s / 2 + 0.6]); },
    };
  };

  B.spinner = (o) => {
    const c = cur(); const S = 5.4, gap = rr(2.4, 3.2);
    const sx = c.x + rr(-0.8, 0.8), sy = c.y + rr(0, 0.5), sz = farEdge(c) - gap - S / 2;
    const pi = addPlat({ x: sx, y: sy, z: sz, sx: S, sz: S, kind: 'spinner' });
    const sp = { plat: pi, needs: [] }; spinners.push(sp);
    const lane = sx + 1.3;
    return {
      attempt(ok) {
        run([c.x + (lane - c.x) * 0.3, c.y, farEdge(c) + 0.4]);
        jump([lane, sy, sz + S / 2 - 0.6]);
        run([lane, sy, sz + 1.0], 4.2);
        alignSpin(sp, ok ? 0.3 : 0.12);
        if (!ok) { hold('idle', 0.12); events.push({ t, kind: 'bonk' }); fall([2.6, 0, 0.4], 2); return; }
        events.push({ t, kind: 'whoosh' });
        jump([lane, sy, sz - 1.0], 1.25, 0.6);
        run([lane, sy, sz - S / 2 + 0.6], 4.2);
      }, end() {},
    };
  };
  const W = 2.4, HALF = Math.PI / W;
  function alignSpin(sp, offset) { // make the bar cross the lane at t+offset; wait if needed to stay in phase
    const need = t + offset;
    if (sp.needs.length) { const base = sp.needs[0]; let k = Math.ceil((need - base) / HALF - 1e-6); const tc = base + k * HALF; if (tc - need > 1e-4) hold('idle', tc - need); }
    sp.needs.push(t + offset);
  }

  B.ferry = (o) => {
    const c = cur(); const s = 2.4, gap = rr(8.5, 10), s2 = 3;
    const fx = c.x + rr(-0.5, 0.5), fy = c.y;
    const zNear = farEdge(c) - 0.6 - s / 2, zFar = farEdge(c) - gap + s / 2 + 0.6;
    const nz = farEdge(c) - gap - s2 / 2, nx = fx + rr(-1.2, 1.2), ny = fy + rr(-0.2, 0.6);
    const T = 4.6, w = 2 * Math.PI / T;
    const fi = addPlat({ x: fx, y: fy, z: (zNear + zFar) / 2, sx: s, sz: s, kind: 'ferry', motion: { mid: (zNear + zFar) / 2, amp: (zNear - zFar) / 2, w, t0: null } });
    addPlat({ x: nx, y: ny, z: nz, sx: s2, sz: s2 });
    const F = plats[fi];
    const fz = (tt) => F.motion.mid + F.motion.amp * Math.cos(w * (tt - F.motion.t0));
    return {
      attempt(ok) {
        run([fx, c.y, farEdge(c) + 0.4]);
        const jd = 0.7;
        if (!ok) { // jumps while the ferry is away
          if (F.motion.t0 === null) F.motion.t0 = t + jd + T / 2 + 0.2;
          jump([fx, fy - 0.7, farEdge(c) - 1.6], 1.4, jd); fall([0, 0, -0.8]); return;
        }
        if (F.motion.t0 === null) F.motion.t0 = t + jd;
        else { const k = Math.ceil((t + jd - F.motion.t0) / T - 1e-6); const tl = F.motion.t0 + k * T; hold('idle', tl - (t + jd)); }
        jump([fx, fy, fz(t + jd)], 1.5, jd);
        ride(fi, [0, 0, 0], T / 2);
        P = [fx, fy, fz(t)];
        jump([nx, ny, nz + s2 / 2 - 0.5]);
      }, end() { run([nx, ny, nz - s2 / 2 + 0.6]); },
    };
  };

  B.vanish = (o) => {
    const c = cur(); const n = o.count || 4; const ts = 1.7; const tiles = [];
    let x = c.x, z = farEdge(c), y = c.y;
    for (let i = 0; i < n; i++) { z -= 1.5 + ts; x += rr(-1.1, 1.1); tiles.push(addPlat({ x, y, z: z + ts / 2, sx: ts, sz: ts, kind: 'vanish', vanish: [] })); }
    const s = 3, nz = z - 2.2 - s / 2, nx = x + rr(-1, 1);
    addPlat({ x: nx, y: y + 0.3, z: nz, sx: s, sz: s });
    return {
      attempt(ok) {
        run([plats[tiles[0]].x * 0.4 + c.x * 0.6, c.y, farEdge(c) + 0.4]);
        const wins = [];
        for (let i = 0; i < n; i++) {
          const p = plats[tiles[i]];
          jump([p.x, p.y, p.z], 1.2, 0.5);
          const w0 = t + 0.42; wins.push([tiles[i], w0]);
          events.push({ t: w0, kind: 'pop' });
          if (!ok && i === n - 2) { hold('wobble', 0.5); fall([0, 0, 0], 1); break; }
          hold('idle', 0.08);
        }
        const until = ok ? t + 4 : t + 0.3; // tiles come back for the retry
        for (const [ti, w0] of wins) plats[ti].vanish.push([w0, Math.max(until, w0 + 1.2)]);
        if (ok) jump([nx, y + 0.3, nz + s / 2 - 0.5]);
      }, end() { run([nx, y + 0.3, nz - s / 2 + 0.6]); },
    };
  };

  B.pad = (o) => {
    const c = cur(); const L = rr(10, 12.5), s = 3.2;
    const padPos = [c.x, c.y, farEdge(c) + 0.5];
    c.deco = 'pad'; c.padZ = farEdge(c) + 0.5;
    const nx = c.x + rr(-2, 2), ny = c.y + rr(0.5, 2.0), nz = farEdge(c) - L - s / 2;
    addPlat({ x: nx, y: ny, z: nz, sx: s, sz: s });
    return {
      attempt(ok) {
        run(padPos);
        events.push({ t, kind: 'boing' });
        if (!ok) { jump([nx + 2.2, ny - 0.8, nz + 0.4], 5.5, 1.5); fall([1.0, 0, -0.5]); return; }
        jump([nx, ny, nz + 0.2], 5.5, 1.55);
      }, end() { run([nx, ny, nz - s / 2 + 0.6]); },
    };
  };

  B.glass = (o) => {
    const c = cur(); const rows = o.rows || 4; const ps = 1.6;
    const R2 = rng((spec.seed || 1) * 31 + plats.length);
    const right = []; for (let i = 0; i < rows; i++) right.push(R2() > 0.5);
    const wrongRow = o.wrongRow ?? Math.min(rows - 1, 1 + Math.floor(R2() * (rows - 1)));
    let z = farEdge(c) - 1.4; const cx = c.x; const panels = [];
    for (let i = 0; i < rows; i++) {
      z -= ps; const a = addPlat({ x: cx - 1.15, y: c.y, z: z + ps / 2, sx: ps, sz: ps, kind: 'glass' });
      const b = addPlat({ x: cx + 1.15, y: c.y, z: z + ps / 2, sx: ps, sz: ps, kind: 'glass' });
      panels.push([a, b]); z -= 1.2;
    }
    const s = 3.2, nz = z - 0.4 - s / 2; addPlat({ x: cx, y: c.y, z: nz, sx: s, sz: s });
    const mark = marks[marks.length - 1]; mark.glassRow = wrongRow;
    return {
      attempt(ok) {
        run([cx, c.y, farEdge(c) + 0.4]);
        for (let i = 0; i < rows; i++) {
          if (i === wrongRow) { mark.choiceAt = mark.choiceAt ?? t; hold('idle', ok ? 0.35 : 0.9); }
          const good = panels[i][right[i] ? 1 : 0], bad = panels[i][right[i] ? 0 : 1];
          const tgt = (!ok && i === wrongRow) ? bad : good; const p = plats[tgt];
          jump([p.x, p.y, p.z], 1.15, 0.5);
          if (!ok && i === wrongRow) { p.breakAt = t + 0.06; events.push({ t: t + 0.06, kind: 'glass' }); fall([0, 0, 0], 1); return; }
          hold('idle', 0.1);
        }
        jump([cx, c.y, nz + s / 2 - 0.5]);
      }, end() { run([cx, c.y, nz - s / 2 + 0.6]); },
    };
  };

  B.stairs = (o) => {
    const c = cur(); const n = o.count || 5; let x = c.x, y = c.y, z = farEdge(c); const st = [];
    for (let i = 0; i < n; i++) { z -= 1.25 + 1.4; y += 0.75; x += rr(-0.8, 0.8); st.push(addPlat({ x, y, z: z + 0.7, sx: 1.4, sz: 1.4, kind: 'step' })); }
    const s = 3, nz = z - 2 - s / 2, ny = y + 0.4; addPlat({ x, y: ny, z: nz, sx: s, sz: s });
    return {
      attempt(ok) {
        run([plats[st[0]].x * 0.4 + c.x * 0.6, c.y, farEdge(c) + 0.4]);
        for (let i = 0; i < n; i++) {
          const p = plats[st[i]]; jump([p.x, p.y, p.z], 1.3, 0.5);
          if (!ok && i === n - 1) { hold('wobble', 0.6); fall([-1.2, 0, 0.2], 1); return; }
          if (o.nearMiss && i === n - 2) hold('wobble', 1.2); else hold('idle', 0.06);
        }
        jump([x, ny, nz + s / 2 - 0.5]);
      }, end() { run([x, ny, nz - s / 2 + 0.6]); },
    };
  };

  B.checkpoint = (o) => {
    const c = cur(); const s = 4.2, L = rr(3.2, 4.2);
    const nx = c.x + rr(-1, 1), ny = c.y + rr(0, 0.5), nz = farEdge(c) - L - s / 2;
    addPlat({ x: nx, y: ny, z: nz, sx: s, sz: s, kind: 'checkpoint' });
    return {
      attempt(ok) { run([c.x, c.y, farEdge(c) + 0.45]); jump([nx, ny, nz + s / 2 - 0.6]); if (!ok) return; },
      end() { run([nx, ny, nz]); events.push({ t, kind: 'checkpoint' }); marks[marks.length - 1].checkpointAt = t; run([nx, ny, nz - s / 2 + 0.6]); },
    };
  };

  // ---------- build the run ----------
  const intro = spec.intro ?? 0.9;
  run([0, 0, 2.2 - intro * 5.6 * 0.6]);
  const obs = spec.obstacles || [];
  obs.forEach((o, i) => {
    const m = { type: o.type, start: t, end: 0, fails: [], label: o.label || '' }; marks.push(m);
    const b = B[o.type](o);
    const tries = o.fail === 'final' ? 1 : (o.fail === true ? 2 : (o.fail || 0) + 1);
    for (let k = 0; k < tries; k++) {
      const ok = o.fail === 'final' ? false : k === tries - 1;
      const R0 = P.slice();
      b.attempt(ok);
      if (!ok && o.fail !== 'final') respawn(R0);
    }
    if (o.fail !== 'final') b.end();
    m.end = t;
  });
  const endedOnFail = obs.length && obs[obs.length - 1].fail === 'final';

  // finish
  let finish = null;
  if (!endedOnFail && spec.finish !== false) {
    const c = cur(); const s = 6, L = rr(3.4, 4.2);
    const nx = c.x, ny = c.y + 0.3, nz = farEdge(c) - L - s / 2;
    addPlat({ x: nx, y: ny, z: nz, sx: s, sz: s, kind: 'finish', color: '#ffc83a' });
    finish = { x: nx, y: ny, z: nz, arch: nz + 0.6 };
    run([c.x, c.y, farEdge(c) + 0.45]);
    jump([nx, ny, nz + s / 2 - 0.6]);
    run([nx, ny, nz - 0.9], 5.0);
    events.push({ t, kind: 'win' });
  }
  const tFinish = t;
  const outro = Math.max(spec.outro ?? (endedOnFail ? 2.2 : 3.2), (spec.minDuration || 0) - t);
  hold(finish ? 'victory' : (endedOnFail ? 'dead' : 'idle'), outro);
  const duration = Math.round(t * 30) / 30;

  // spinner phases: theta(t) = W*t + ph, bar along lane (theta = 0 mod pi) at needs[0]
  for (const sp of spinners) plats[sp.plat].spin = { w: W, ph: sp.needs.length ? -W * sp.needs[0] : 0 };
  // ferries never used: park them
  for (const p of plats) if (p.motion && p.motion.t0 === null) p.motion.t0 = 0;

  // captions: resolve symbolic times
  const resolve = (at) => {
    if (typeof at === 'number') return at;
    const m = /^(o(\d+)(end)?|fail(\d*)|finish|end|choice(\d+))([+-]\d+(?:\.\d+)?)?$/.exec(at);
    if (!m) return 0; let base = 0;
    if (m[2] !== undefined) base = m[3] ? marks[+m[2]].end : marks[+m[2]].start;
    else if (m[1].startsWith('fail')) base = failTimes[m[4] ? +m[4] : 0] ?? 0;
    else if (m[1] === 'finish') base = tFinish;
    else if (m[1] === 'end') base = duration;
    else if (m[5] !== undefined) base = marks[+m[5]].choiceAt ?? marks[+m[5]].start;
    return base + (m[6] ? parseFloat(m[6]) : 0);
  };
  const caps = (spec.captions || []).map((c) => {
    const a = resolve(c.at); const b = c.until !== undefined ? resolve(c.until) : a + (c.dur || 2.2);
    return { a, b: Math.min(b, duration + 1), text: c.text, style: c.style || 'normal' };
  }).sort((x, y) => x.a - y.a);
  for (let i = 0; i < caps.length - 1; i++) caps[i].b = Math.min(caps[i].b, caps[i + 1].a);

  return { theme, plats, segs, events: events.sort((a, b) => a.t - b.t), marks, duration, tFinish, finish, fails, failTimes, caps, endedOnFail, hazardY };
}

// character state at time t
export function charState(C, time) {
  const S = C.segs; let seg = S[S.length - 1];
  for (const s of S) if (time < s.t1) { seg = s; break; }
  const s = Math.min(1, Math.max(0, (time - seg.t0) / seg.d));
  const a = seg.from, b = seg.to || seg.from;
  let p, yaw = Math.PI, visible = true, tumble = 0;
  if (seg.type === 'run') p = [lerp(a[0], b[0], s), lerp(a[1], b[1], s), lerp(a[2], b[2], s)];
  else if (seg.type === 'jump') p = [lerp(a[0], b[0], s), lerp(a[1], b[1], s) + seg.h * 4 * s * (1 - s), lerp(a[2], b[2], s)];
  else if (seg.type === 'fall') { const k = s; p = [lerp(a[0], b[0], k), a[1] + 1.0 * k * (1 - k) * 2 - (a[1] - b[1]) * k * k, lerp(a[2], b[2], k)]; tumble = k * 3.5 * (seg.spin || 1); }
  else if (seg.type === 'ride') { const F = C.plats[seg.plat]; const fz = F.motion.mid + F.motion.amp * Math.cos(F.motion.w * (time - F.motion.t0)); p = [F.x + seg.off[0], F.y + seg.off[1], fz + seg.off[2]]; }
  else if (seg.type === 'victory') { const k = time - seg.t0; const ph = (k % 0.8) / 0.8; p = [a[0], a[1] + (k > 0.3 ? 0.9 * 4 * ph * (1 - ph) : 0), a[2]]; }
  else p = a.slice();
  if (seg.type === 'dead') visible = false;
  const dx = b[0] - a[0], dz = b[2] - a[2];
  if ((seg.type === 'run' || seg.type === 'jump') && Math.abs(dx) + Math.abs(dz) > 0.01) yaw = Math.atan2(dx, dz);
  return { pos: p, seg, s, yaw, visible, tumble };
}

// where the camera should look: ignores falls (stays at the edge)
export function camAnchor(C, time) {
  const st = charState(C, time);
  if (st.seg.type === 'fall' || st.seg.type === 'dead') return st.seg.from;
  return st.pos;
}
