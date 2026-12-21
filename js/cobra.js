// cobra.js — the giant COBRA (worker artcobra, 2026-12-20): an original serpent built in code (three.js), the art-direction test next to the Imugi.
// Design note docs/design/cobra.md; every number is in cobra-config.js (check() at load). Nothing in the game loads this file unless the address says ?monster=cobra
// (cobrashow.js), cobra.html is its DEV page; with the switch off the game is bit for bit main.
//
// A SIBLING of imugi.js, same conventions: a chain of N nodes that follows a centre line (a dense polyline from the head joint back, in the cobra's frame: +Z ahead, +Y up,
// +X its left), the nodes put one link apart along it, a tube through them (rings of RING sides, a scale texture on it with glowing crack lines), an ink hull (a back-face
// tube INK_W wider) for the dark outline, a head of simple wedge forms on node 0 with a hinged jaw, a hood (the nodes behind the head flare sideways and flatten: a node's
// bone matrix carries the scale), spikes down its back, a spiked tail club. It is DRAWN AS A BATCH: a few skinned meshes on one skeleton (the tube, the head / spikes / club,
// the glows, the ink), bones refreshed from the pose only when the renderer asks: ~4 draw calls + the shadow pass, whatever the pose.
//
// THE POSES (one centre line each; pose() blends them by `rear`):
//   REAR   the head on a hooked neck over a column, the body in a coil (a spiral) round the column's foot, the tail out of the coil with its club held up
//   SLITHER the body on a serpentine path (the path slides back under it, shown in place), the front raised
//   + strike (the head lunges at a target; the coil lets out the length the neck needs), swipe (the tail's heading turned, more toward its tip), hood (0..1), sway
//   Cobra.anim(name, t) gives a state's parameters for the demo: idle, flare, strike, swipe, slither, cycle.
// follow(s, L, ...) lays the body on a head trail a caller gives (for a later fight); anchors(s) the weak spots' places (the names are COBRA.PARTS, shape only).
//
// The PURE part (the centre lines, the chain, the frames: typed arrays, no THREE) works in a bare Node (`require('./cobra.js')`: tests/cobra.js `pure`). Building needs THREE.
// Three.js draws Math.random for every object's uuid: building one uses a private stream; posing makes no objects and draws nothing. Its own design randomness (the texture's
// cells, the spikes' sizes) is a seeded stream. The game's seeded stream is never touched. No blood, no flesh, no gore anywhere (PEGI 12): segments overlap, ends never show.
(function () {
'use strict';

const CFG = typeof window !== 'undefined' && window.CobraCfg ? window.CobraCfg : require('./cobra-config.js');
const N = CFG.N;
const PI = Math.PI, TAU = 2 * Math.PI;
const smooth = t => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// (Math.sqrt, never Math.hypot, on every per-tick path: V8's Math.hypot makes an array a call)
const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
function prof(P, t) {
    for (let k = 1; k < P.length; k++) if (t <= P[k][0]) {
        const [a, ka] = P[k - 1], [b, kb] = P[k];
        return ka + (kb - ka) * smooth((t - a) / (b - a));
    }
    return P[P.length - 1][1];
}
function stream(n) {
    let a = Math.imul(0x9e3779b9, n + 1) | 0;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const newLine = n => ({ n, x: new Float64Array(n), y: new Float64Array(n), z: new Float64Array(n) });

// ════════════════════════════════════════════════════════════════════════════════════
// THE PURE CORE: the chain's sizes, the centre lines, the nodes' places and frames
// ════════════════════════════════════════════════════════════════════════════════════

// the spiral the coil lies on: r(th) = R0 + k g(th), g = th² / (1 + th) (no kink where the elbow joins it); arc lengths tabled every STEP rad
const SP_STEP = 0.01;
function spiralTable(R, maxTh) {
    const R0 = R.R0, k = R.DR / TAU, n = Math.ceil(maxTh / SP_STEP) + 1, th = new Float64Array(n), l = new Float64Array(n);
    const rr = t => R0 + k * t * t / (1 + t), dr = t => k * (t * (2 + t)) / ((1 + t) * (1 + t));
    for (let i = 0; i < n; i++) {
        th[i] = i * SP_STEP;
        if (i) { const m = th[i] - SP_STEP / 2, r = rr(m), d = dr(m); l[i] = l[i - 1] + SP_STEP * Math.sqrt(r * r + d * d); }
    }
    return { th, l, n, rr, dr };
}

// the chain's sizes and every array the poses use; C: the config table (a test may pass a changed copy)
function rig(C = N) {
    const HL = C.HEAD.L, Lb = C.L - HL, n = Math.round(Lb / C.SEG) + 1, seg = Lb / (n - 1);
    const rx = new Float64Array(n), ry = new Float64Array(n), d = new Float64Array(n), shape = new Float64Array(n), thin = new Float64Array(n);
    const K = C.CLUB;
    for (let i = 0; i < n; i++) {
        d[i] = i * seg;
        let k = i === n - 1 ? 0.02 : prof(C.PROF, i / (n - 1)), r = C.R * k;
        const e = (n - 1 - i) * seg;                                          // m from the tail tip
        if (e < K.len && i < n - 1) {                                          // the club: a bulb, pointed toward the tip
            const b = K.r * smooth((K.len - e) / (K.len * 0.4)) * (e < K.tip ? Math.pow(e / K.tip, 0.55) : 1);
            r = Math.max(r * (e < K.tip ? Math.pow(e / K.tip, 0.55) : 1), b);
        }
        rx[i] = r; ry[i] = r * C.FLAT;
        const hs = d[i] <= C.HOOD.len ? prof(C.HOOD.shape, d[i] / C.HOOD.len) : 0;
        shape[i] = hs;                                                         // how far the hood's outline reaches here (× HOOD.w)
        thin[i] = Math.min(1, hs * 1.5);                                       // how flat it is here
    }
    const s = { C, N: n, seg, Lb, HL, rx, ry, d, shape, thin, ts: 0, posed: 0, o: null, clubAt: n - 1 - Math.round(K.len / seg) };
    s.rxMax = Math.max(...rx); s.ryMax = Math.max(...ry);
    s.markNode = Math.round(C.HOOD.mark * C.HOOD.len / seg);                 // the node under the hood's skull marking
    s.lineN = Math.ceil((Lb + 3) / C.DU) + 1;
    s.line = newLine(s.lineN); s.lineA = newLine(s.lineN); s.lineB = newLine(s.lineN);
    s.F = { p: new Float64Array(3 * n), t: new Float64Array(3 * n), u: new Float64Array(3 * n), l: new Float64Array(3 * n) };
    s.sx = new Float64Array(n).fill(1); s.sy = new Float64Array(n).fill(1);     // each node's scale now (the hood)
    s.serp = serpent(C.SLITHER, Lb, C.DU);
    s.sp = spiralTable(C.REAR, TAU * C.REAR.TURNS_MAX);
    s.nk = { n: 80, x: new Float64Array(81), y: new Float64Array(81), z: new Float64Array(81), l: new Float64Array(81), px: new Float64Array(81), py: new Float64Array(81), pf: new Float64Array(81), pc: new Float64Array(81) };
    s.azCoil = Math.atan2(C.REAR.HAND * C.REAR.ELBOW, -C.REAR.R0);                // the way from the column to the coil's middle (a strike toward it goes over it)
    s.rmf = new Float64Array(3 * n); s.vl = new Float64Array(n);                   // the belly frames carried down from the head, how level each tangent is
    s.rear = null; s.y0 = null;
    s.hA = { psi: new Float64Array(s.lineN), phi: new Float64Array(s.lineN) }; s.hB = { psi: new Float64Array(s.lineN), phi: new Float64Array(s.lineN) };
    return s;
}

// ── the slither's serpentine path (x = A sin(2πz / λ)), resampled every DU of its length; u = 0 at z = 0 ──
function serpent(S, Lb, DU) {
    const { A, lam } = S, zA = -(Lb + 2 * lam + 6), zB = 2 * lam + 2, dz = 0.01;
    const n = Math.ceil((zB - zA) / dz), fx = new Float64Array(n + 1), fz = new Float64Array(n + 1), fl = new Float64Array(n + 1);
    for (let k = 0; k <= n; k++) {
        const z = zA + k * dz; fx[k] = A * Math.sin(TAU * z / lam); fz[k] = z;
        fl[k] = k ? fl[k - 1] + Math.sqrt((fx[k] - fx[k - 1]) * (fx[k] - fx[k - 1]) + dz * dz) : 0;
    }
    const k0 = Math.round(-zA / dz), kl = Math.round((lam - zA) / dz);
    const uOff = fl[k0], Lam = fl[kl] - fl[k0];
    const m = Math.floor(fl[n] / DU), X = new Float64Array(m), Z = new Float64Array(m);
    for (let i = 0, j = 0; i < m; i++) {
        const L = i * DU;
        while (j < n - 1 && fl[j + 1] < L) j++;
        const f = (L - fl[j]) / (fl[j + 1] - fl[j] || 1);
        X[i] = fx[j] + (fx[j + 1] - fx[j]) * f; Z[i] = fz[j] + (fz[j + 1] - fz[j]) * f;
    }
    return { X, Z, u0: -uOff, Lam, m };
}
function serpAt(P, u, DU, o) {
    const f = (u - P.u0) / DU, i = Math.max(0, Math.min(P.m - 2, Math.floor(f))), g = f - i;
    o.x = P.X[i] + (P.X[i + 1] - P.X[i]) * g; o.z = P.Z[i] + (P.Z[i + 1] - P.Z[i]) * g;
    return o;
}
const _a = { x: 0, z: 0 };
// the slither's centre line from the head joint back (y: the height above resting, without the body's own half-height)
function slitherLine(s, ts, out) {
    const S = s.C.SLITHER, DU = s.C.DU, P = s.serp, uh = ((S.v * ts) % P.Lam + P.Lam) % P.Lam;
    const zh = serpAt(P, uh, DU, _a).z;
    for (let k = 0; k < out.n; k++) {
        const d = k * DU; serpAt(P, uh - d, DU, _a);
        out.x[k] = _a.x; out.z[k] = _a.z - zh; out.y[k] = S.lift * (1 - smooth(d / S.liftLen));
    }
}

// ── the rear pose's centre line ──
// the neck: ONE continuous curve from the column's foot to the head. Its shape is a cubic Bézier in the plane over the column's axis (f the distance ahead of the axis, y the height) with the sway as
// a side offset; the curve is then WALKED from its foot to the head a segment at a time and every segment is turned by its own share of the head's yaw (aim) and tilt (look): the head's turn is made by
// all the joints (each a small share, the most near the middle of the neck, none at the foot where the body meets the coil), never at one joint. Lengths are kept (every segment only turns).
function angDiff(a, b) { let d = a - b; while (d > PI) d -= TAU; while (d < -PI) d += TAU; return d; }
function neck(s, o, ts) {
    const C = s.C, R = C.REAR, S = C.STRIKE, NK = C.NECK, k = s.nk;
    const st = o.strike, e = st > 0 ? st : 0, w = st < 0 ? clamp(-st / S.windMax, 0, 1) : 0;
    const bob = R.BOB.A * Math.sin(TAU * ts / R.BOB.per) * (1 - e);
    let hf = R.BZ, hy = R.H + bob;
    const low = e > 0 ? lerp(S.low, S.over, smooth(1 - Math.abs(angDiff(o.aim, s.azCoil)) / S.overW)) : S.low;   // (toward the coil: over it)
    hf = lerp(hf, S.reach, e) - S.windBack * w; hy = lerp(hy, low, e) + S.windUp * w;
    const down = lerp(R.HEAD_DOWN, S.down, e), dl = Math.sqrt(1 + down * down), df = 1 / dl, dy = -down / dl;
    const k1 = R.K1 + S.k1 * e, k2 = R.K2 + S.k2 * e;
    const p0f = hf, p0y = hy, p1f = hf - df * k1, p1y = hy - dy * k1, p2f = 0, p2y = R.ELBOW + k2, p3f = 0, p3y = R.ELBOW;
    const sw = R.SWAY, omega = TAU * ts / sw.per, n = k.n;
    let l = 0, px = 0, py = 0, pz = 0;
    for (let i = 0; i <= n; i++) {                                              // the plane's curve, from the head (i = 0) to the foot
        const t = i / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, dd = t * t * t;
        const f = a * p0f + b * p1f + c * p2f + dd * p3f, y = a * p0y + b * p1y + c * p2y + dd * p3y;
        const g = 1 - t, gg = g * g * (3 - 2 * g) * g;
        const xl = sw.A * gg * Math.sin(omega - sw.lag * (1 - gg) * PI);        // the sway, none at the column's foot
        k.px[i] = xl; k.py[i] = y; k.pf[i] = f;
        if (i) { const ddx = xl - px, ddy = y - py, ddz = f - pz; l += Math.sqrt(ddx * ddx + ddy * ddy + ddz * ddz); }
        k.pc[i] = l; px = xl; py = y; pz = f;
    }
    // walk it from the foot, each segment turned by the yaw and the tilt its place along the neck has taken so far
    const aim = o.aim, look = o.look, zc = -R.BZ;
    k.x[n] = 0; k.y[n] = R.ELBOW; k.z[n] = zc;
    let X = 0, Y = R.ELBOW, Z = zc;
    for (let i = n - 1; i >= 0; i--) {
        const dxl = k.px[i] - k.px[i + 1], dyp = k.py[i] - k.py[i + 1], dfp = k.pf[i] - k.pf[i + 1];
        const tau = 1 - 0.5 * (k.pc[i] + k.pc[i + 1]) / l;                      // 0 at the foot .. 1 at the head
        const psi = aim * smooth(tau / NK.YAW_END), al = look * smooth((tau - NK.LOOK_FROM) / (1 - NK.LOOK_FROM));
        const ca = Math.cos(al), sa = Math.sin(al), f2 = dfp * ca + dyp * sa, y2 = -dfp * sa + dyp * ca;
        const cs = Math.cos(psi), sn = Math.sin(psi);
        X += dxl * cs + f2 * sn; Y += y2; Z += -dxl * sn + f2 * cs;
        k.x[i] = X; k.y[i] = Y; k.z[i] = Z;
    }
    for (let i = 0; i <= n; i++) k.l[i] = k.pc[i];
    return l;
}

// the rear line: the neck, the elbow, the coil, the tail (written into out; the lengths are kept in s.rear)
function rearLine(s, ts, o, out) {
    const C = s.C, R = C.REAR, DU = C.DU, hand = R.HAND, zc = -R.BZ, re = R.ELBOW, sp = s.sp, k = s.nk, T = R.TAIL;
    const Ln = neck(s, o, ts), Le = PI / 2 * re;
    const total = (out.n - 1) * DU;
    // the coil takes what the neck and the tail leave of the body (never more than TURNS_MAX of a turn, never less than 2 m)
    let Lc = s.Lb - Ln - Le - T.len;
    Lc = clamp(Lc, 2, sp.l[sp.n - 1]);
    // the spiral's end: th at Lc
    let ji = 0; while (ji < sp.n - 2 && sp.l[ji + 1] < Lc) ji++;
    const thE = sp.th[ji] + (Lc - sp.l[ji]) / ((sp.l[ji + 1] - sp.l[ji]) || 1) * SP_STEP;
    const Cx = hand * re, Cz = zc - R.R0;
    const spAt = (th, q) => {
        const r = sp.rr(th), dr = sp.dr(th), sn = Math.sin(th), cs = Math.cos(th);
        q.x = Cx + hand * r * sn; q.z = Cz + r * cs;
        q.hx = hand * (dr * sn + r * cs); q.hz = dr * cs - r * sn;            // the tangent
    };
    const q = _sq, e0 = Ln + Le, e1 = e0 + Lc;
    spAt(thE, q);
    const kEnd = 1 / Math.max(0.5, sp.rr(thE));                                // the coil's curvature where the tail leaves it
    let tx = q.x, tz = q.z, psi = Math.atan2(q.hx, q.hz), j = 0, jt = 0;
    const Lt = Math.max(1, total - e1);
    s.rear = { Ln, Le, Lc, Lt, turns: thE / TAU };
    const swipe = o.swipe * C.SWIPE.angle;
    for (let i = 0; i < out.n; i++) {
        const d = i * DU;
        if (d <= Ln) {                                                         // the neck
            while (j < k.n - 1 && k.l[j + 1] < d) j++;
            const f = (d - k.l[j]) / ((k.l[j + 1] - k.l[j]) || 1);
            out.x[i] = k.x[j] + (k.x[j + 1] - k.x[j]) * f; out.y[i] = k.y[j] + (k.y[j + 1] - k.y[j]) * f; out.z[i] = k.z[j] + (k.z[j + 1] - k.z[j]) * f;
        } else if (d <= e0) {                                                  // the elbow: down the column, round into the coil
            const al = (d - Ln) / re;
            out.x[i] = hand * re * (1 - Math.cos(al)); out.y[i] = re - re * Math.sin(al); out.z[i] = zc;
        } else if (d <= e1) {                                                  // the coil
            const lc = d - e0;
            while (jt < sp.n - 2 && sp.l[jt + 1] < lc) jt++;
            const th = sp.th[jt] + (lc - sp.l[jt]) / ((sp.l[jt + 1] - sp.l[jt]) || 1) * SP_STEP;
            spAt(th, q);
            out.x[i] = q.x; out.y[i] = 0; out.z[i] = q.z;
        } else {                                                               // the tail: its heading from the coil's, the curl relaxing, the swipe turning it
            const sT = d - e1, f = Math.min(1, sT / Lt);
            psi += hand * lerp(kEnd, T.curve, smooth(sT / T.relax)) * DU;
            const sw = swipe * Math.pow(f, C.SWIPE.ramp) + T.swing * Math.sin(TAU * ts / R.SWAY.per * 1.3 - sT * 0.5) * Math.pow(f, 1.2);
            const h = psi + hand * sw;
            tx += Math.sin(h) * DU; tz += Math.cos(h) * DU;
            out.x[i] = tx; out.z[i] = tz;
            out.y[i] = T.rise * smooth((f - T.riseFrom) / (1 - T.riseFrom));
        }
    }
    return out;
}
const _sq = { x: 0, z: 0, hx: 0, hz: 0 };

// ── the chain on the line: node i i links along it (3D), the line first lifted by the body's own half-height there (so a link keeps its length where the body narrows) ──
function placeChain(s, L) {
    const p = s.F.p, last = s.N - 1, n = L.n, Y = s.y0 && s.y0.length >= n ? s.y0 : (s.y0 = new Float64Array(n));
    const LX = L.x, LY = L.y, LZ = L.z, ry = s.ry, seg = s.seg;
    for (let k = 0; k < n; k++) Y[k] = LY[k];
    for (let pass = 0; pass < 3; pass++) {
        for (let k = 0, d = 0, py = 0; k < n; k++) {
            const y = pass ? LY[k] : Y[k];
            if (k) d += len3(LX[k] - LX[k - 1], y - py, LZ[k] - LZ[k - 1]);
            py = y;
            const f = Math.min(last, d / seg), i = Math.min(last - 1, Math.floor(f));
            LY[k] = Y[k] + ry[i] + (ry[i + 1] - ry[i]) * (f - i);
        }
    }
    let acc = 0, k = 0;
    for (let i = 0; i < s.N; i++) {
        const want = i * seg;
        let dl = 0;
        for (;;) {
            dl = len3(LX[k + 1] - LX[k], LY[k + 1] - LY[k], LZ[k + 1] - LZ[k]);
            if (acc + dl >= want || k >= n - 2) break;
            acc += dl; k++;
        }
        const f = (want - acc) / (dl || 1e-9);
        p[3 * i] = LX[k] + (LX[k + 1] - LX[k]) * f;
        p[3 * i + 1] = LY[k] + (LY[k + 1] - LY[k]) * f;
        p[3 * i + 2] = LZ[k] + (LZ[k + 1] - LZ[k]) * f;
    }
}
// each node's frame: t toward the head, u its back (as near world up as it can be), l its left.
// Where the body is level u is the world's up (the belly down). Where it stands up (the raised neck) there is no up to go by, so the frame is CARRIED down from the head (the belly stays on the front of the
// neck's curve), and the roll that brings it to the belly-down of the coil is spread over TWIST_LEN m above where the body lies down: the belly plates turn a little at every joint, never all at one.
// The roll is kept continuous in the head's yaw (ROLL: the roll the belly needs at aim 0, and how it follows the aim), so a long sweep of the head never wraps.
function frames(s) {
    const { p, t, u, l } = s.F, n = s.N, NK = s.C.NECK, ur = s.rmf, vl = s.vl, seg = s.seg;
    for (let i = 0; i < n; i++) {
        const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
        let tx = p[3 * a] - p[3 * b], ty = p[3 * a + 1] - p[3 * b + 1], tz = p[3 * a + 2] - p[3 * b + 2];
        const tl = len3(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
        t[3 * i] = tx; t[3 * i + 1] = ty; t[3 * i + 2] = tz;
        vl[i] = Math.sqrt(Math.max(0, 1 - ty * ty));
    }
    // the carried frame (the head's up, turned along the curve step by step)
    let ux = 0, uy = 1, uz = 0;
    for (let i = 0; i < n; i++) {
        const j = 3 * i, tx = t[j], ty = t[j + 1], tz = t[j + 2];
        if (i === 0) { ux = -ty * tx; uy = 1 - ty * ty; uz = -ty * tz; if (vl[0] < 0.15) { ux = 0; uy = 0; uz = 1; } }
        const dd = ux * tx + uy * ty + uz * tz; ux -= dd * tx; uy -= dd * ty; uz -= dd * tz;
        const ul = len3(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
        ur[j] = ux; ur[j + 1] = uy; ur[j + 2] = uz;
    }
    // the twist zone: from where the body first stands up (steep) to where it has lain down again (level) — none on a body that never stands up.
    // Its end is the crossing of the level mark BETWEEN two nodes (a fraction, so the zone slides smoothly as the neck moves, never jumps a node), the roll the belly needs there is read at the two nodes round it
    let ia = -1, ib = -1;
    for (let i = 0; i < n; i++) { if (ia < 0) { if (vl[i] < NK.STEEP) ia = i; } else if (vl[i] > NK.FLATT) { ib = i; break; } }
    let roll = 0, d0 = 0, tw = NK.TWIST_LEN;
    if (ib > 0) {
        const o = s.o, E = smooth(o ? o.rear : 1) * s.C.REAR.HAND * (NK.ROLL.a0 + NK.ROLL.k * (o ? o.aim : 0)) * (s.C.REAR.HAND === 1 ? 1 : 1);
        const Dat = i => {
            const j = 3 * i, tx = t[j], ty = t[j + 1], tz = t[j + 2];
            let wx = -ty * tx, wy = 1 - ty * ty, wz = -ty * tz; const wl = len3(wx, wy, wz) || 1; wx /= wl; wy /= wl; wz /= wl;
            const rx = ur[j], ry = ur[j + 1], rz = ur[j + 2];
            const cx = ry * wz - rz * wy, cy = rz * wx - rx * wz, cz = rx * wy - ry * wx;       // ur x w
            return Math.atan2(tx * cx + ty * cy + tz * cz, rx * wx + ry * wy + rz * wz);
        };
        let D1 = Dat(ib - 1), D2 = Dat(ib);
        D1 += TAU * Math.round((E - D1) / TAU);                                                  // the turn nearest the one the aim asks for: continuous in the aim
        D2 += TAU * Math.round((D1 - D2) / TAU);
        const fr = clamp((NK.FLATT - vl[ib - 1]) / ((vl[ib] - vl[ib - 1]) || 1), 0, 1), db = ((ib - 1) + fr) * seg;
        roll = lerp(D1, D2, fr); tw = Math.min(NK.TWIST_LEN, db); d0 = db - tw;
        s.roll = roll; s.zoneA = ia; s.zoneB = ib;
    } else { s.roll = 0; s.zoneA = -1; s.zoneB = -1; }
    let px = 0, py = 1, pz = 0;
    for (let i = 0; i < n; i++) {
        const j = 3 * i, tx = t[j], ty = t[j + 1], tz = t[j + 2];
        let vx, vy, vz;
        if (ib > 0 && i < ib) {                                                                  // the carried frame, rolled by its share
            const r = roll * smooth((i * seg - d0) / tw), c = Math.cos(r), sn = Math.sin(r);
            const qx = ur[j], qy = ur[j + 1], qz = ur[j + 2];
            vx = qx * c + (ty * qz - tz * qy) * sn; vy = qy * c + (tz * qx - tx * qz) * sn; vz = qz * c + (tx * qy - ty * qx) * sn;
        } else if (vl[i] > 0.15) { vx = -ty * tx; vy = 1 - ty * ty; vz = -ty * tz; }             // level enough: the world's up
        else { vx = px; vy = py; vz = pz; }                                                      // (nearly vertical, nowhere to be turned: as the one before)
        const dd = vx * tx + vy * ty + vz * tz; vx -= dd * tx; vy -= dd * ty; vz -= dd * tz;
        const vn = len3(vx, vy, vz) || 1; vx /= vn; vy /= vn; vz /= vn;
        px = vx; py = vy; pz = vz;
        u[j] = vx; u[j + 1] = vy; u[j + 2] = vz;
        l[j] = vy * tz - vz * ty; l[j + 1] = vz * tx - vx * tz; l[j + 2] = vx * ty - vy * tx;
    }
}
// the hood's scale at each node: it flares sideways to HOOD.w m (shape) and flattens. hood 0 is NOT shut (round 3: the neck fins never vanish): it is FOLDED, H.fold of the way
// open (about 1.4x the neck, a flat fan lying along it); 1 is the full fan. s.hk is the share of the full fan the nodes are scaled by now
function hoodScale(s, hood) {
    const H = s.C.HOOD, k = H.fold + (1 - H.fold) * clamp(hood, 0, 1);
    s.hk = k;
    for (let i = 0; i < s.N; i++) {
        const W = H.w * s.shape[i];
        s.sx[i] = 1 + k * Math.max(0, W / s.rx[i] - 1);
        s.sy[i] = 1 - k * s.thin[i] * (1 - H.thin);
    }
}
// folded <-> flared takes HOOD_BLEND s: the hood value moved toward a target by dt s at that rate (for a caller that sets it from events: threatened, calm); the timelines below ramp it themselves
function hoodEase(cur, target, dt) {
    const step = dt / N.HOOD_BLEND;
    return cur + clamp(target - cur, -step, step);
}
// the calm hood: folded, a touch open, breathing (a whole number of breaths in the idle's 6.4 s and the turn's 13 s: the state ends where the next begins)
const breath = (t, per) => N.HOOD_REST + N.HOOD_BREATH.a * Math.sin(TAU * t / (per || N.HOOD_BREATH.per));

// two lines blended by their HEADINGS (each line as the way it turns step by step: an azimuth made continuous along it, a pitch; blended, then walked on from the blended
// head a DU at a time): the length stays, and a coil unwinds into the slither instead of shrinking into it (a point-by-point blend of two lines the same length is shorter
// than either, and a blend of their directions folds where they point opposite ways)
function headings(L, h, DU) {
    let psi = 0, first = true;
    for (let k = 0; k < L.n - 1; k++) {
        const dx = L.x[k + 1] - L.x[k], dy = L.y[k + 1] - L.y[k], dz = L.z[k + 1] - L.z[k], hz = Math.sqrt(dx * dx + dz * dz);
        if (hz > 0.2 * DU) {
            let a = Math.atan2(dx, dz);
            if (first) { while (a < PI / 2) a += TAU; while (a > PI * 1.5) a -= TAU; first = false; }   // (the body goes back, -Z: PI)
            else { while (a - psi > PI) a -= TAU; while (a - psi < -PI) a += TAU; }
            psi = a;
        }
        h.psi[k] = psi; h.phi[k] = Math.atan2(dy, hz);
    }
}
function blend(out, A, B, e, DU, ha, hb) {
    headings(A, ha, DU); headings(B, hb, DU);
    out.x[0] = lerp(B.x[0], A.x[0], e); out.y[0] = lerp(B.y[0], A.y[0], e); out.z[0] = lerp(B.z[0], A.z[0], e);
    for (let k = 1; k < out.n; k++) {
        const psi = lerp(hb.psi[k - 1], ha.psi[k - 1], e), phi = lerp(hb.phi[k - 1], ha.phi[k - 1], e), c = Math.cos(phi) * DU;
        out.x[k] = out.x[k - 1] + Math.sin(psi) * c; out.y[k] = out.y[k - 1] + Math.sin(phi) * DU; out.z[k] = out.z[k - 1] + Math.cos(psi) * c;
    }
    for (let k = 0; k < out.n; k++) if (out.y[k] < 0) out.y[k] = 0;
}

const DEF = { rear: 1, hood: -1, strike: 0, swipe: 0, aim: 0, jaw: 0.03, look: 0 };
// one pose: the centre line (the rear's and the slither's, blended by o.rear), the chain, the frames, the hood's scale
function poseCore(s, ts, o) {
    const C = s.C, P = s.o || (s.o = Object.assign({}, DEF));
    for (const key in DEF) P[key] = o && o[key] !== undefined ? o[key] : DEF[key];
    if (P.hood < 0) P.hood = C.HOOD_REST;
    const w = clamp(P.rear, 0, 1);
    s.ts = ts;
    const L = s.line;
    if (w >= 1) rearLine(s, ts, P, L);
    else if (w <= 0) slitherLine(s, ts, L);
    else {
        rearLine(s, ts, P, s.lineA); slitherLine(s, ts, s.lineB);
        blend(L, s.lineA, s.lineB, smooth(w), s.C.DU, s.hA, s.hB);
    }
    placeChain(s, L);
    frames(s);
    hoodScale(s, P.hood);
    s.posed++;
    return s;
}
// the body laid on a head trail the caller gives: L = { n, x, y, z } from the head joint back, about DU apart (the line is copied, never changed)
function followCore(s, L, ts, o) {
    const P = s.o || (s.o = Object.assign({}, DEF));
    for (const key in DEF) P[key] = o && o[key] !== undefined ? o[key] : DEF[key];
    if (P.hood < 0) P.hood = s.C.HOOD_REST;
    const n = L.n, B = s.fol && s.fol.n === n ? s.fol : (s.fol = newLine(n));
    for (let k = 0; k < n; k++) { B.x[k] = L.x[k]; B.y[k] = L.y[k]; B.z[k] = L.z[k]; }
    s.ts = ts;
    placeChain(s, B);
    frames(s);
    hoodScale(s, P.hood);
    s.posed++;
    return s;
}

// cobraplay (the cobra fight): the pose between the REAR (the coil under the head) and the body lying on a head TRAIL the caller gives (the hunting slither), `rear` 1 = the coil, 0 = the trail,
// blended by headings exactly as `poseCore` blends the in-place slither (the length stays). L = { n: s.lineN, x, y, z }: the line from the head joint back in the cobra's frame (+Z ahead, the body
// goes back along -Z), about DU apart; it is copied, never changed. Nothing here changes `poseCore` / `followCore`: a page that never calls it poses as before.
function poseTrailCore(s, ts, o, L) {
    const P = s.o || (s.o = Object.assign({}, DEF));
    for (const key in DEF) P[key] = o && o[key] !== undefined ? o[key] : DEF[key];
    if (P.hood < 0) P.hood = s.C.HOOD_REST;
    const w = clamp(P.rear, 0, 1), n = s.lineN;
    if (L.n !== n) throw new Error('cobra.js poseTrail: the trail has ' + L.n + ' points, the cobra needs ' + n + ' (s.lineN)');
    s.ts = ts;
    const B = s.lineB;
    if (w >= 1) rearLine(s, ts, P, s.line);
    else {
        for (let k = 0; k < n; k++) { B.x[k] = L.x[k]; B.y[k] = L.y[k]; B.z[k] = L.z[k]; }
        if (w <= 0) { const D = s.line; for (let k = 0; k < n; k++) { D.x[k] = B.x[k]; D.y[k] = B.y[k]; D.z[k] = B.z[k]; } }
        else { rearLine(s, ts, P, s.lineA); blend(s.line, s.lineA, B, smooth(w), s.C.DU, s.hA, s.hB); }
    }
    placeChain(s, s.line);
    frames(s);
    hoodScale(s, P.hood);
    s.posed++;
    return s;
}

// ── the animation states (parameters over time, for the demo and for later jobs) ──
const A = N.ANIM;
const SEGS = (() => {
    const out = []; let t = 0;
    for (const nm of A.cycle.order) { const d = A[nm].period * (A.reps[nm] || 1); out.push({ name: nm, t0: t, t1: t + d }); t += d; }
    return { list: out, total: t };
})();
function stateParams(name, t, o) {
    if (name === 'proof') {                                                        // the turn, then a strike straight ahead
        const T0 = A.turn.period, u0 = ((t % A.proof.period) + A.proof.period) % A.proof.period;
        return u0 < T0 ? stateParams('turn', u0, o) : stateParams('strike', u0 - T0, o);
    }
    const a = A[name], C = N, rest = C.HOOD_REST;
    o.rear = 1; o.hood = rest; o.strike = 0; o.swipe = 0; o.aim = 0; o.jaw = 0.03; o.look = 0; o.name = name;
    const u = ((t % a.period) + a.period) % a.period;
    switch (name) {
        case 'idle': o.hood = breath(t); o.jaw = 0.03 + 0.02 * Math.sin(TAU * t / 2.7); break;
        case 'turn': {                                                          // the head looks one way, sweeps to the other (slowly), holds, comes back: every joint of the neck takes its share
            const Ld = a.lead, Sw = a.sweep, Hd = a.hold, Bk = a.back;
            o.hood = breath(t, a.period / 4);
            if (u < Ld) o.aim = -a.aim * smooth(u / Ld);
            else if (u < Ld + Sw) o.aim = lerp(-a.aim, a.aim, smooth((u - Ld) / Sw));
            else if (u < Ld + Sw + Hd) o.aim = a.aim;
            else if (u < Ld + Sw + Hd + Bk) o.aim = a.aim * (1 - smooth((u - Ld - Sw - Hd) / Bk));
            break;
        }
        case 'flare': {
            const f = u < a.rise ? smooth(u / a.rise) : u < a.rise + a.hold ? 1 : 1 - smooth((u - a.rise - a.hold) / a.fall);
            o.hood = lerp(rest, 1, f); o.jaw = 0.03 + 0.3 * f; o.look = -0.06 * f; break;
        }
        case 'strike': {
            const W = a.wind, Lg = a.lunge, H = a.hold, Rc = a.recover, Bl = C.HOOD_BLEND;
            if (u < W) { const e = smooth(u / W); o.strike = -C.STRIKE.windMax * e; o.hood = lerp(rest, 1, smooth(u / Bl)); o.jaw = 0.03; }
            else if (u < W + Lg) { const e = (u - W) / Lg; o.strike = lerp(-C.STRIKE.windMax, 1, e * e * (3 - 2 * e)); o.hood = 1; o.jaw = 0.03 + 0.9 * smooth(e * 1.3); o.look = 0.12 * e; }
            else if (u < W + Lg + H) { o.strike = 1; o.hood = 1; o.jaw = 0.93; o.look = 0.12; }
            else if (u < W + Lg + H + Rc) { const e = smooth((u - W - Lg - H) / Rc); o.strike = 1 - e; o.hood = lerp(1, rest, smooth((u - W - Lg - H) / Bl)); o.jaw = 0.93 * (1 - e) + 0.03 * e; o.look = 0.12 * (1 - e); }
            break;
        }
        case 'swipe': {
            const W = a.wind, Sw = a.sweep, H = a.hold, Rc = a.recover, Bl = C.HOOD_BLEND;
            o.hood = lerp(rest, 0.75, smooth(u / Bl));
            if (u < W) o.swipe = -0.6 * smooth(u / W);
            else if (u < W + Sw) o.swipe = lerp(-0.6, 1, smooth((u - W) / Sw));
            else if (u < W + Sw + H) o.swipe = 1;
            else if (u < W + Sw + H + Rc) { const e = smooth((u - W - Sw - H) / Rc); o.swipe = 1 - e; o.hood = lerp(0.75, rest, smooth((u - W - Sw - H) / Bl)); }
            else o.hood = rest;
            break;
        }
        case 'slither': {                                                      // lower, slither, rise again (the cycle does the same over its own segment)
            const b = Math.min(A.cycle.blend, a.period / 3);
            o.rear = 1 - smooth(u / b) * smooth((a.period - u) / b);
            o.hood = lerp(rest, 0, 1 - o.rear); o.jaw = 0.03 + 0.02 * Math.sin(t * 1.3); break;
        }
    }
    return o;
}
function animCore(name, t, o = {}) {
    if (name !== 'cycle') return stateParams(name, t, o);
    const T = SEGS.total, tt = ((t % T) + T) % T, seg = SEGS.list.find(q => tt >= q.t0 && tt < q.t1) || SEGS.list[0];
    stateParams(seg.name, tt - seg.t0, o);
    if (seg.name === 'slither') {                                              // lower, slither, rear up again
        const dur = seg.t1 - seg.t0, l = tt - seg.t0, b = A.cycle.blend;
        o.rear = 1 - smooth(l / b) * smooth((dur - l) / b);
        o.hood = lerp(N.HOOD_REST, 0, 1 - o.rear);
    }
    return o;
}

const core = { hoodEase, breath, rig, poseCore, followCore, slitherLine, rearLine, placeChain, frames, hoodScale, animCore, stateParams, prof, smooth, SEGS, newLine, len3, stream, DEF, poseTrailCore, blend, headings };      // cobraplay: poseTrailCore, blend, headings


// ── measuring helpers on the pure chain (a test reads these in a bare Node too) ──
// how near two parts of the body far apart along it come (1: touching; under 1: through each other)
function crossing(s) {
    const p = s.F.p, n = s.N, gapN = Math.ceil(4 * s.rxMax / s.seg);
    let lo = Infinity, at = null;
    for (let i = 0; i < n; i++) for (let j = i + gapN; j < n; j++) {
        const dx = p[3 * i] - p[3 * j], dy = p[3 * i + 1] - p[3 * j + 1], dz = p[3 * i + 2] - p[3 * j + 2];
        const h = Math.sqrt(dx * dx + dz * dz) / (s.rx[i] + s.rx[j]), v = Math.abs(dy) / (s.ry[i] + s.ry[j]), q = Math.sqrt(h * h + v * v);
        if (q < lo) { lo = q; at = [i, j]; }
    }
    return { min: lo, at };
}
// the links' lengths now, as a share of one link (min, max)
function links(s) {
    const p = s.F.p;
    let lo = Infinity, hi = 0;
    for (let i = 0; i < s.N - 1; i++) {
        const d = len3(p[3 * i] - p[3 * i + 3], p[3 * i + 1] - p[3 * i + 4], p[3 * i + 2] - p[3 * i + 5]);
        lo = Math.min(lo, d); hi = Math.max(hi, d);
    }
    return { min: lo / s.seg, max: hi / s.seg };
}
// the tightest bend of the chain: radius of curvature over the body's half-width there
function bend(s) {
    const p = s.F.p;
    let mn = Infinity, at = -1;
    for (let i = 1; i < s.N - 1; i++) {
        const ax = p[3 * i] - p[3 * i - 3], ay = p[3 * i + 1] - p[3 * i - 2], az = p[3 * i + 2] - p[3 * i - 1];
        const bx = p[3 * i + 3] - p[3 * i], by = p[3 * i + 4] - p[3 * i + 1], bz = p[3 * i + 5] - p[3 * i + 2];
        const la = len3(ax, ay, az), lb = len3(bx, by, bz), cs = (ax * bx + ay * by + az * bz) / (la * lb);
        const ang = Math.acos(clamp(cs, -1, 1)), r = (la + lb) / 2 / Math.max(ang, 1e-6) / s.rx[i];
        if (r < mn) { mn = r; at = i; }
    }
    return { min: mn, at };
}
// the parts' places in the cobra's own frame (the table COBRA.PARTS names them): { id: { x, y, z, r } }, r the reach of its hit sphere
function anchors(s) {
    const p = s.F.p, t = s.F.t, u = s.F.u, C = s.C, out = {};
    const at = (i, back, r) => {
        i = clamp(Math.round(i), 0, s.N - 1);
        return { x: p[3 * i] + u[3 * i] * back, y: p[3 * i + 1] + u[3 * i + 1] * back, z: p[3 * i + 2] + u[3 * i + 2] * back, r };
    };
    for (const id in C.PARTS) {
        const nd = C.PARTS[id].node;
        if (nd === 'head') {
            const k = C.HEAD.L * 0.45;
            out[id] = { x: p[0] + t[0] * k, y: p[1] + t[1] * k, z: p[2] + t[2] * k, r: C.HEAD.W * 0.5 };
        } else if (nd === 'mark') out[id] = at(s.markNode, s.ry[s.markNode] * s.sy[s.markNode] + 0.1, C.HOOD.markW * 0.6);
        else if (nd === 'club') { out[id] = at(s.clubAt + (s.N - 1 - s.clubAt) * 0.45, 0, C.CLUB.r * 1.4); }
        else { const a = Math.min(nd[0], s.N - 1), b = Math.min(nd[1], s.N - 1), m = (a + b) / 2; out[id] = at(m, 0, s.rxMax * 1.6 + (b - a) * s.seg * 0.25); }
    }
    return out;
}
// what the config's CONDITIONS read (the fact names), now
function facts(s) {
    const o = s.o || DEF, i = Math.round(s.clubAt + (s.N - 1 - s.clubAt) * 0.45), y = s.F.p[3 * i + 1] - s.ry[i];
    return { rear: clamp(o.rear, 0, 1), hood: o.hood, tailUp: Math.max(0, y), strike: o.strike, state: o.strike > 0.3 ? 'strike' : o.strike < -0.05 ? 'windup' : 'idle', dead: false };
}

// ════════════════════════════════════════════════════════════════════════════════════
// THE THREE PART: the textures, the geometry packed into a few skinned meshes, the bones
// ════════════════════════════════════════════════════════════════════════════════════
const TH = typeof window !== 'undefined' && window.THREE ? window.THREE : null;
const PAL = N.PAL;
let seed = 0xc0b7a11;
function rnd() { seed = (seed + 0x6d2b79f5) | 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
function quiet(fn) { const mr = Math.random; Math.random = rnd; try { return fn(); } finally { Math.random = mr; } }
function hash2(a, b, sd) {
    let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul((b | 0) + 0x165667b1, 0x85ebca6b) ^ Math.imul(sd | 0, 0xc2b2ae35);
    h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
}
const wrapN = (a, n) => ((a % n) + n) % n;
const colCache = new Map();
function rgb(hex) {
    let c = colCache.get(hex);
    if (!c) { const k = new TH.Color(hex); c = [k.r, k.g, k.b]; colCache.set(hex, c); }
    return c;
}

// ── the scale texture: dark plates in a hex lattice, a cream belly band with bars across it, glowing crack lines along some plate edges (the emissive map) ──
// Drawn in metres of a hex 1 m across (6 round the body, 4 rows to a repeat): jittered corners shared by neighbours, so the plates fit; wraps both ways.
let TX = null;
function textures() {
    if (TX) return TX;
    const X = N.TEX, W = X.size, cells = X.cells, rows = X.rows;
    const Rh = 1 / Math.sqrt(3), rowH = 1.5 * Rh, texH = rows * rowH, kx = W / cells, ky = W / texH;
    const mk = () => { const c = document.createElement('canvas'); c.width = c.height = W; return c; };
    const A = mk(), E = mk(), a = A.getContext('2d'), e = E.getContext('2d');
    const css = (hex, m) => 'rgb(' + Math.min(255, ((hex >> 16) & 255) * m) + ',' + Math.min(255, ((hex >> 8) & 255) * m) + ',' + Math.min(255, (hex & 255) * m) + ')';
    a.fillStyle = css(PAL.edge, 1); a.fillRect(0, 0, W, W);
    e.fillStyle = '#000'; e.fillRect(0, 0, W, W);
    const J = 0.13;
    const corner = (x, y) => {
        const qx = wrapN(Math.round(x / 0.5), 2 * cells), qy = wrapN(Math.round(y / (Rh / 2)), 3 * rows);
        return [x + (hash2(qx, qy, 11) - 0.5) * 2 * J, y + (hash2(qx, qy, 12) - 0.5) * 2 * J, qx * 4096 + qy];
    };
    a.lineJoin = e.lineJoin = 'round'; a.lineCap = e.lineCap = 'round';
    for (let r = 0; r < rows; r++) for (let c = 0; c < cells; c++) {
        const cx = c + 0.5 + 0.5 * (r & 1), cy = Rh + r * rowH, sh = hash2(c, r, 5);
        const pts = [];
        for (let k = 0; k < 6; k++) { const an = Math.PI / 6 + k * Math.PI / 3; pts.push(corner(cx + Rh * Math.cos(an), cy + Rh * Math.sin(an))); }
        const base = sh < 0.3 ? PAL.plateDark : sh < 0.78 ? PAL.plate : PAL.plateLight, tone = 0.9 + 0.2 * hash2(c, r, 6);
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
            const dx = ox * cells * kx, dy = oy * texH * ky, P = pts.map(q => [q[0] * kx + dx, q[1] * ky + dy, q[2]]);
            if (P.every(q => q[0] < -20 || q[0] > W + 20) || P.every(q => q[1] < -20 || q[1] > W + 20)) continue;
            a.beginPath(); P.forEach((q, k) => k ? a.lineTo(q[0], q[1]) : a.moveTo(q[0], q[1])); a.closePath();
            a.fillStyle = css(base, tone); a.fill();
            // a bevel: the plate's middle a little lighter
            const mx = P.reduce((s2, q) => s2 + q[0], 0) / 6, my = P.reduce((s2, q) => s2 + q[1], 0) / 6;
            a.beginPath(); P.forEach((q, k) => { const x = mx + (q[0] - mx) * 0.62, y = my + (q[1] - my) * 0.62; k ? a.lineTo(x, y) : a.moveTo(x, y); }); a.closePath();
            a.fillStyle = 'rgba(255,248,235,0.07)'; a.fill();
            a.lineWidth = 3.2; a.strokeStyle = css(PAL.edge, 1);
            a.beginPath(); P.forEach((q, k) => k ? a.lineTo(q[0], q[1]) : a.moveTo(q[0], q[1])); a.closePath(); a.stroke();
            for (let k = 0; k < 6; k++) {                                            // cracks along some of the plate edges
                const p0 = P[k], p1 = P[(k + 1) % 6], id = hash2(Math.min(p0[2], p1[2]), Math.max(p0[2], p1[2]), 7);
                if (id >= X.cracks) continue;
                const jx = (hash2(p0[2], p1[2], 8) - 0.5) * 0.16 * kx, jy = (hash2(p0[2], p1[2], 9) - 0.5) * 0.16 * ky;
                const x0 = p0[0] + (p1[0] - p0[0]) * 0.1, y0 = p0[1] + (p1[1] - p0[1]) * 0.1, x1 = p0[0] + (p1[0] - p0[0]) * 0.9, y1 = p0[1] + (p1[1] - p0[1]) * 0.9;
                const mx2 = (p0[0] + p1[0]) / 2 + jx, my2 = (p0[1] + p1[1]) / 2 + jy;
                a.lineWidth = 7; a.strokeStyle = 'rgba(14,8,5,0.9)'; a.beginPath(); a.moveTo(x0, y0); a.lineTo(mx2, my2); a.lineTo(x1, y1); a.stroke();
                for (const [w, st] of [[12, 'rgba(255,110,20,0.28)'], [6.5, 'rgba(255,122,20,0.8)'], [2.6, css(PAL.crackHot, 1)]]) {
                    e.lineWidth = w; e.strokeStyle = st; e.beginPath(); e.moveTo(x0, y0); e.lineTo(mx2, my2); e.lineTo(x1, y1); e.stroke();
                }
            }
        }
    }
    // the cream belly band down the middle (u 0.5), plates across it, no glow on it
    const b0 = (0.5 - X.belly) * W, b1 = (0.5 + X.belly) * W, bh = W / X.bars;
    a.fillStyle = css(PAL.belly, 1); a.fillRect(b0, 0, b1 - b0, W);
    a.fillStyle = css(PAL.bellyEdge, 1); a.fillRect(b0 - 6, 0, 6, W); a.fillRect(b1, 0, 6, W);
    for (let i = 0; i < X.bars; i++) {
        const y = i * bh;
        a.fillStyle = 'rgba(70,58,34,0.6)'; a.fillRect(b0, y, b1 - b0, 3.5);
        a.fillStyle = 'rgba(255,250,225,0.16)'; a.fillRect(b0 + 3, y + 6, b1 - b0 - 6, bh * 0.28);
        a.fillStyle = 'rgba(0,0,0,0.10)'; a.fillRect(b0, y + bh * 0.66, b1 - b0, bh * 0.34);
    }
    e.fillStyle = '#000'; e.fillRect(b0 - 8, 0, b1 - b0 + 16, W);
    const mk2 = cv => {
        const t = new TH.CanvasTexture(cv);
        t.colorSpace = TH.SRGBColorSpace; t.wrapS = t.wrapT = TH.RepeatWrapping; t.anisotropy = 4;
        return t;
    };
    TX = { alb: mk2(A), emi: mk2(E) };
    TX.alb.name = 'cobra-scales'; TX.emi.name = 'cobra-cracks';
    return TX;
}

// ── a bag of triangles: positions, face normals, colours (and uvs), each vertex on one bone ──
const newBag = uv => ({ P: [], Q: [], C: [], U: uv ? [] : null, B: [] });
function vert(g, bone, p, n, c, u, v) {
    g.P.push(p[0], p[1], p[2]); g.Q.push(n[0], n[1], n[2]); g.C.push(c[0], c[1], c[2]); g.B.push(bone);
    if (g.U) g.U.push(u || 0, v || 0);
}
const _n = [0, 0, 0];
function faceN(a, b, c) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const l = Math.sqrt(x * x + y * y + z * z) || 1;
    _n[0] = x / l; _n[1] = y / l; _n[2] = z / l;
    return _n;
}
function tri(g, bone, a, b, c, col) { const n = faceN(a, b, c); vert(g, bone, a, n, col); vert(g, bone, b, n, col); vert(g, bone, c, n, col); }
function quad(g, bone, a, b, c, d, col) { tri(g, bone, a, b, c, col); tri(g, bone, a, c, d, col); }
// a triangle turned to face away from `from` (for round shapes)
function triOut(g, bone, a, b, c, col, from) {
    const n = faceN(a, b, c), d = (a[0] + b[0] + c[0]) / 3 - from[0], e = (a[1] + b[1] + c[1]) / 3 - from[1], f = (a[2] + b[2] + c[2]) / 3 - from[2];
    if (n[0] * d + n[1] * e + n[2] * f < 0) tri(g, bone, a, c, b, col); else tri(g, bone, a, b, c, col);
}
// a box from two rectangles (the back one at z0: half-width w0, y from a0 to b0; the front at z1)
function frus(g, bone, z0, w0, a0, b0, z1, w1, a1, b1, col) {
    const p = [[-w0, a0, z0], [w0, a0, z0], [w0, b0, z0], [-w0, b0, z0], [-w1, a1, z1], [w1, a1, z1], [w1, b1, z1], [-w1, b1, z1]];
    quad(g, bone, p[0], p[3], p[2], p[1], col); quad(g, bone, p[4], p[5], p[6], p[7], col);
    quad(g, bone, p[0], p[1], p[5], p[4], col); quad(g, bone, p[3], p[7], p[6], p[2], col);
    quad(g, bone, p[0], p[4], p[7], p[3], col); quad(g, bone, p[1], p[2], p[6], p[5], col);
}
// an axis-aligned box
function aabb(g, bone, x0, x1, y0, y1, z0, z1, col) {
    const p = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    quad(g, bone, p[0], p[3], p[2], p[1], col); quad(g, bone, p[4], p[5], p[6], p[7], col);
    quad(g, bone, p[0], p[1], p[5], p[4], col); quad(g, bone, p[3], p[7], p[6], p[2], col);
    quad(g, bone, p[0], p[4], p[7], p[3], col); quad(g, bone, p[1], p[2], p[6], p[5], col);
}
// a closed loft: rings of the same number of points (each ring's points in order round it), the faces between them turned outward, the two ends capped
function loft(g, bone, rings, col) {
    const m = rings[0].length, cen = r => { let x = 0, y = 0, z = 0; for (const p of r) { x += p[0]; y += p[1]; z += p[2]; } return [x / m, y / m, z / m]; };
    for (let i = 0; i < rings.length - 1; i++) {
        const a = rings[i], b = rings[i + 1], ca = cen(a), cb = cen(b), c = [(ca[0] + cb[0]) / 2, (ca[1] + cb[1]) / 2, (ca[2] + cb[2]) / 2];
        for (let j = 0; j < m; j++) {
            const j2 = (j + 1) % m;
            triOut(g, bone, a[j], a[j2], b[j2], col, c); triOut(g, bone, a[j], b[j2], b[j], col, c);
        }
    }
    const e = rings.length - 1;
    for (const [r, o] of [[rings[0], rings[e]], [rings[e], rings[0]]]) {
        const c = cen(r), co = cen(o);
        for (let j = 0; j < m; j++) triOut(g, bone, r[j], r[(j + 1) % m], c, col, co);
    }
}
// labfix1: the same closed loft written as SKIN (texture coordinates, a tint a number): each face's coordinates are a plane through its dominant axis (a top: x, z; a side: y, z; a front / back: x, y),
// scaled so one scale plate of the body's texture is `HS.CELL` m across (u: 1 / (cells x CELL) a metre; v: 1 / (CELL x rows x 0.866) a metre, as the tube's own v steps); u stays inside -0.4..0.4 for the
// head's size (the cream belly band is at u 0.5)
function loftSkin(g, bone, rings, k, HS, X) {
    const ku = 1 / (X.cells * HS.CELL), kv = 1 / (HS.CELL * X.rows * 0.866), col = [k, k, k];
    const face = (a, b, c, from) => {
        let n = faceN(a, b, c);
        const d0 = (a[0] + b[0] + c[0]) / 3 - from[0], d1 = (a[1] + b[1] + c[1]) / 3 - from[1], d2 = (a[2] + b[2] + c[2]) / 3 - from[2];
        if (n[0] * d0 + n[1] * d1 + n[2] * d2 < 0) { const t = b; b = c; c = t; n = faceN(a, b, c); }
        const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]), top = ay >= ax && ay >= az, side = !top && ax >= az;
        for (const w of [a, b, c]) vert(g, bone, w, n, col, (top ? w[0] : side ? w[1] : w[0]) * ku, (top ? w[2] : side ? w[2] : w[1]) * kv);
    };
    const m = rings[0].length, cen = r => { let x = 0, y = 0, z = 0; for (const p of r) { x += p[0]; y += p[1]; z += p[2]; } return [x / m, y / m, z / m]; };
    for (let i = 0; i < rings.length - 1; i++) {
        const a = rings[i], b = rings[i + 1], ca = cen(a), cb = cen(b), c = [(ca[0] + cb[0]) / 2, (ca[1] + cb[1]) / 2, (ca[2] + cb[2]) / 2];
        for (let j = 0; j < m; j++) { const j2 = (j + 1) % m; face(a[j], a[j2], b[j2], c); face(a[j], b[j2], b[j], c); }
    }
    const e = rings.length - 1;
    for (const [r, o] of [[rings[0], rings[e]], [rings[e], rings[0]]]) { const c = cen(r), co = cen(o); for (let j = 0; j < m; j++) face(r[j], r[(j + 1) % m], c, co); }
}
// a cone: its base centred at `b` (inside the body), pointing along `d`, base radius r, length len
function spike(g, bone, b, d, r, len, sides, col) {
    let dl = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]) || 1;
    const dx = d[0] / dl, dy = d[1] / dl, dz = d[2] / dl;
    // e1 = d x ref, e2 = d x e1
    const rx = Math.abs(dy) < 0.9 ? 0 : 1, ry = Math.abs(dy) < 0.9 ? 1 : 0;
    let e1x = dy * 0 - dz * ry, e1y = dz * rx - dx * 0, e1z = dx * ry - dy * rx;
    const el = Math.sqrt(e1x * e1x + e1y * e1y + e1z * e1z) || 1; e1x /= el; e1y /= el; e1z /= el;
    const e2x = dy * e1z - dz * e1y, e2y = dz * e1x - dx * e1z, e2z = dx * e1y - dy * e1x;
    const tip = [b[0] + dx * len, b[1] + dy * len, b[2] + dz * len];
    for (let k = 0; k < sides; k++) {
        const a0 = TAU * k / sides, a1 = TAU * (k + 1) / sides, c0 = Math.cos(a0) * r, s0 = Math.sin(a0) * r, c1 = Math.cos(a1) * r, s1 = Math.sin(a1) * r;
        tri(g, bone, [b[0] + e1x * c0 + e2x * s0, b[1] + e1y * c0 + e2y * s0, b[2] + e1z * c0 + e2z * s0], [b[0] + e1x * c1 + e2x * s1, b[1] + e1y * c1 + e2y * s1, b[2] + e1z * c1 + e2z * s1], tip, col);
    }
}
function ell(g, bone, c, rx, ry, rz, seg, rings, col) {
    const P = [];
    for (let i = 0; i <= rings; i++) {
        const th = -PI / 2 + PI * i / rings, row = [];
        for (let j = 0; j < seg; j++) { const ph = TAU * j / seg; row.push([c[0] + Math.cos(th) * Math.cos(ph) * rx, c[1] + Math.sin(th) * ry, c[2] + Math.cos(th) * Math.sin(ph) * rz]); }
        P.push(row);
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
        const j2 = (j + 1) % seg;
        if (i > 0) triOut(g, bone, P[i][j], P[i][j2], P[i + 1][j2], col, c);
        if (i < rings - 1) triOut(g, bone, P[i][j], P[i + 1][j2], P[i + 1][j], col, c);
    }
}
const append = (dst, src) => { if (dst.U && src.U) for (let i = 0; i < src.U.length; i++) dst.U.push(src.U[i]); for (let i = 0; i < src.P.length; i++) dst.P.push(src.P[i]); for (let i = 0; i < src.Q.length; i++) dst.Q.push(src.Q[i]); for (let i = 0; i < src.C.length; i++) dst.C.push(src.C[i]); for (let i = 0; i < src.B.length; i++) dst.B.push(src.B[i]); };
// the ink hull of a bag's pieces: every vertex pushed out along the average of the face normals at its place (welded by bone and position) by d
function inflate(src, d) {
    const out = newBag(false), n = src.B.length, map = new Map(), key = i => src.B[i] + '|' + Math.round(src.P[3 * i] * 300) + ',' + Math.round(src.P[3 * i + 1] * 300) + ',' + Math.round(src.P[3 * i + 2] * 300);
    for (let i = 0; i < n; i++) {
        const k = key(i); let a = map.get(k);
        if (!a) map.set(k, a = [0, 0, 0]);
        a[0] += src.Q[3 * i]; a[1] += src.Q[3 * i + 1]; a[2] += src.Q[3 * i + 2];
    }
    for (let i = 0; i < n; i++) {
        const a = map.get(key(i)), l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1;
        out.P.push(src.P[3 * i] + a[0] / l * d, src.P[3 * i + 1] + a[1] / l * d, src.P[3 * i + 2] + a[2] / l * d);
        out.Q.push(0, 0, 0); out.C.push(1, 1, 1); out.B.push(src.B[i]);
    }
    return out;
}

// ── the geometry: every piece packed into four bags (the tube, the plates / spikes / teeth, the glows, the ink), each vertex on one bone ──
// Bones: 0..N-1 the nodes (the hood's scale in their matrices), N the head, N+1 the jaw, N+2.. the rim spikes (two a rim node: left, right: unscaled, put at the hood's edge)
const SIN = [], COS = [];
for (let j = 0; j <= N.RING; j++) { const a = TAU * j / N.RING; SIN.push(Math.sin(a)); COS.push(Math.cos(a)); }
const ZERO = [0, 0, 0];
// the skull marking: glowing crack lines on the back of the hood, in the body's own crack style (a dim halo, the orange line, a hot core); points are (u across -1..1, v along 0 head end .. 1 body end)
const SK_OUT = (() => {
    const L = [[0, 0.03], [-0.4, 0.05], [-0.74, 0.14], [-0.92, 0.3], [-0.96, 0.46], [-0.88, 0.6], [-0.7, 0.68], [-0.58, 0.76], [-0.52, 0.86], [-0.38, 0.93], [-0.2, 0.98], [0, 1.0]];
    const R = L.slice(0, -1).reverse().slice(0, -1).map(p => [-p[0], p[1]]);
    return L.concat(R);
})();
const SK_EYE = [[-0.62, 0.3], [-0.38, 0.34], [-0.15, 0.47], [-0.3, 0.53], [-0.54, 0.46]];
const SK_NOSE = [[-0.11, 0.62], [0.11, 0.62], [0, 0.77]];
const SK_TEETH = (() => { const o = []; for (let k = 0; k < 7; k++) o.push([-0.45 + 0.15 * k, k % 2 ? 0.94 : 0.82]); return o; })();
const SK_SUT = [[0, 0.07], [0, 0.27]];
function geometry(s) {
    const C = s.C, n = s.N, RING = C.RING, X = C.TEX, K = C.CLUB, HD = C.HEAD, H = C.HOOD, rr = stream(77);
    const HEAD = n, JAW = n + 1, RIM0 = n + 2;
    const skin = newBag(true), parts = newBag(false), glow = newBag(false), hull = newBag(false);
    // labfix1: the head's plates as the body's skin (scales and glowing cracks), or flat colour as on main (HEADSKIN.ON false, or ?cobrahead=flat on the page)
    const HS = C.HEADSKIN, hsOn = HS.ON && !(typeof location !== 'undefined' && /[?&]cobrahead=flat(&|$)/.test(location.search || '')), hs = hsOn ? newBag(true) : null;
    const hloft = (bone, rings, col, key) => hsOn ? loftSkin(hs, bone, rings, HS.TINT[key], HS, X) : loft(parts, bone, rings, col);
    const cPlate = rgb(PAL.plate), cLight = rgb(PAL.plateLight), cDark = rgb(PAL.plateDark), cBone = rgb(PAL.bone), cBoneD = rgb(PAL.boneDark), cTeeth = rgb(PAL.teeth);
    const cEye = rgb(PAL.eye), cMouth = rgb(PAL.mouth), cCrack = rgb(PAL.crack), cHot = rgb(PAL.crackHot), cInk = rgb(PAL.ink), cClub = rgb(PAL.club);
    // ── the tube: a ring of RING + 1 vertices a node (the last repeats the first for the texture's seam) ──
    const vv = new Float64Array(n), tint = [];
    for (let i = 0; i < n; i++) {
        if (i) { const r = 0.5 * (Math.sqrt((s.rx[i - 1] ** 2 + s.ry[i - 1] ** 2) / 2) + Math.sqrt((s.rx[i] ** 2 + s.ry[i] ** 2) / 2)); vv[i] = vv[i - 1] + s.seg * X.cells / (TAU * Math.max(0.12, r) * X.rows * 0.866); }
        const e = (n - 1 - i) * s.seg, w = e < K.len ? smooth((K.len - e) / (K.len * 0.4)) : 0;       // the club a warmer brown
        tint.push([1 + 0.38 * w, 1 - 0.02 * w, 1 - 0.14 * w]);
    }
    const W1 = [1, 1, 1];
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < RING; j++) {
        for (const [a, b] of [[i, j], [i, j + 1], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i + 1, j]]) {
            vert(skin, a, [SIN[b] * s.rx[a], COS[b] * s.ry[a], 0], ZERO, tint[a], b / RING, vv[a]);
            vert(hull, a, [SIN[b] * (s.rx[a] + C.INK_W), COS[b] * (s.ry[a] + C.INK_W), 0], ZERO, W1);
        }
    }
    // the cap: a fan on node 0's ring, the flared hood's top under the head
    for (let j = 0; j < RING; j++) {
        vert(skin, 0, [0, 0, 0.12], ZERO, tint[0], 0.25, vv[0]);
        vert(skin, 0, [SIN[j + 1] * s.rx[0], COS[j + 1] * s.ry[0], 0], ZERO, tint[0], (j + 1) / RING, vv[0]);
        vert(skin, 0, [SIN[j] * s.rx[0], COS[j] * s.ry[0], 0], ZERO, tint[0], j / RING, vv[0]);
    }
    // ── the head: a small faceted wedge (bone HEAD; the joint at the origin, +Z ahead, +Y up, +X left), the brow angled over the eyes, the snout tapering to a point; the jaw (bone JAW) hinged under it ──
    const sw = HD.W / 2.7, sh = HD.H / 1.45, sl = HD.L / 3.9, HLz = HD.L - 0.7;           // (the stations are for the nominal head; the config's sizes scale them)
    const ST = [[-0.7, 0.95, 0.55, -0.38], [0.2, 1.3, 0.72, -0.42], [1.1, 1.05, 0.66, -0.36], [1.9, 0.72, 0.5, -0.28], [2.6, 0.46, 0.34, -0.2], [3.2, 0.22, 0.16, -0.1]];
    const stat = (z, k) => { const zz = z / sl; let i = 0; while (i < ST.length - 2 && zz > ST[i + 1][0]) i++; const a = ST[i], b = ST[i + 1], q = clamp((zz - a[0]) / (b[0] - a[0]), 0, 1); return lerp(a[k], b[k], q) * (k === 1 ? sw : sh); };
    const ring8 = (z, hw, top, bot) => { const hh = top - bot, m = a => bot + a * hh; return [[hw * 0.62, top, z], [hw, m(0.58), z], [hw * 0.82, m(0.14), z], [hw * 0.4, bot, z], [-hw * 0.4, bot, z], [-hw * 0.82, m(0.14), z], [-hw, m(0.58), z], [-hw * 0.62, top, z]]; };
    const skull = ST.map(q => ring8(q[0] * sl, q[1] * sw, q[2] * sh, q[3] * sh));
    hloft(HEAD, skull, cPlate, 'skull');
    const crown = [];                                                                    // the pale crown plate down the top
    const CROWN_Z = [-0.5, 0.4, 1.3, 2.0, 2.55];                                          // (the crown's stations; the crown ridge below reads them too)
    for (const z of CROWN_Z) { const w = stat(z, 1) * 0.5, y = stat(z, 2) - 0.01; crown.push([[-w, y, z], [-w * 0.45, y + 0.13, z], [w * 0.45, y + 0.13, z], [w, y, z]]); }
    hloft(HEAD, crown, cLight, 'crown');
    const BROW = [[0.0, 0.25, 1.28, 0.9, 0.42], [1.0, 0.3, 1.05, 0.8, 0.36], [1.9, 0.25, 0.8, 0.56, 0.2]];            // the brow ridge: z, x in, x out, y top, y bottom: sloping down to the snout and out
    for (const sg of [-1, 1]) {
        hloft(HEAD, BROW.map(([z, xi, xo, yt, yb]) => [[sg * xi, yt, z], [sg * xo, yt - 0.2, z], [sg * xo, yb, z], [sg * xi, yb + 0.14, z]]), cBoneD, 'brow');
        const cheek = [[-0.15, 1.0, 1.36, 0.34, -0.34], [0.7, 1.1, 1.42, 0.1, -0.3], [1.5, 0.78, 1.0, 0.0, -0.26]];        // the cheek plate
        hloft(HEAD, cheek.map(([z, xi, xo, yt, yb]) => [[sg * xi, yt, z], [sg * xo, yt - 0.1, z], [sg * (xo - 0.12), yb, z], [sg * (xi - 0.1), yb, z]]), cDark, 'cheek');
        ell(glow, HEAD, [sg * 0.94, 0.2, 1.15], 0.2, 0.15, 0.4, 8, 4, cEye);                                              // the eyes
        ell(glow, HEAD, [sg * 0.1, 0.11, HLz - 0.12], 0.06, 0.05, 0.06, 6, 3, cMouth);                                      // the nostrils
        spike(parts, HEAD, [sg * 0.6, 0.5, -0.3], [sg * 0.35, 0.55, -0.75], 0.2, 1.4, 6, cBone);                            // the horns
        spike(parts, HEAD, [sg * 1.05, 0.2, -0.1], [sg * 0.9, 0.25, -0.4], 0.15, 0.9, 5, cBone);
        spike(parts, HEAD, [sg * 1.2, -0.1, 0.5], [sg * 0.8, -0.25, -0.55], 0.16, 0.9, 5, cBone);                           // cheek spikes
        spike(parts, HEAD, [sg * 0.18, stat(2.55, 3), 2.55], [0, -1, 0.12], 0.12, 0.95, 6, cTeeth);                         // the fangs
        for (let k = 0; k < 4; k++) {
            const z = 1.0 + 0.4 * k, hw = stat(z, 1), bt = stat(z, 3), jz = 0.5 + 0.55 * k;
            spike(parts, HEAD, [sg * hw * 0.58, bt + 0.12, z], [0, -1, 0.05], 0.07, 0.3, 4, cTeeth);
            spike(parts, JAW, [sg * (0.6 - 0.1 * k), stat(jz, 3) + 0.04, jz], [0, 1, 0.05], 0.06, 0.26, 4, cTeeth);
        }
        spike(parts, JAW, [sg * 0.15, stat(2.6, 3) + 0.05, 2.6], [0, 1, 0.25], 0.1, 0.55, 5, cTeeth);                       // the lower fangs
    }
    spike(parts, HEAD, [0, 0.62, -0.5], [0, 0.55, -0.83], 0.2, 1.3, 6, cBone);                                          // the crest
    for (let k = 0; k < 3; k++) spike(parts, HEAD, [0, stat(1.5 + 0.45 * k, 2) + 0.12, 1.5 + 0.45 * k], [0, 1, -0.5], 0.09, 0.28, 4, cBoneD);
    const jz = [0.1, 0.8, 1.6, 2.4, 3.0], jw = [0.8, 0.72, 0.5, 0.3, 0.14], jt = [0.42, 0.46, 0.36, 0.26, 0.16];           // the lower jaw: a tapering wedge under the head's own underside
    hloft(JAW, jz.map((z, k) => { const top = stat(z, 3) + 0.02; return [[-jw[k], top, z], [jw[k], top, z], [jw[k] * 0.74, top - jt[k], z], [-jw[k] * 0.74, top - jt[k], z]]; }), cDark, 'jaw');
    quad(glow, HEAD, [-stat(0.3, 1) * 0.4, stat(0.3, 3) - 0.01, 0.3], [stat(0.3, 1) * 0.4, stat(0.3, 3) - 0.01, 0.3], [stat(3.15, 1) * 0.4, stat(3.15, 3) - 0.01, 3.15], [-stat(3.15, 1) * 0.4, stat(3.15, 3) - 0.01, 3.15], cMouth);   // the palate and the jaw's floor: the mouth's glow
    quad(glow, JAW, [-jw[0] * 0.6, stat(0.2, 3) - 0.03, 0.2], [-jw[4] * 0.6, stat(2.9, 3) - 0.03, 2.9], [jw[4] * 0.6, stat(2.9, 3) - 0.03, 2.9], [jw[0] * 0.6, stat(0.2, 3) - 0.03, 0.2], cMouth);
    // ── the dorsal ridge, the flanks' spikes ──
    const hoodEnd = Math.ceil((H.len + 0.6) / s.seg), jit = () => 0.85 + 0.3 * rr(), SZ = C.R;           // (the spikes were tuned on a body of R 1)
    for (let i = hoodEnd; i < n - 3; i++) {
        const k = s.rx[i] / C.R;
        if (i % 2 === 0) spike(parts, i, [0, s.ry[i] * 0.92, 0], [0, 1, -0.45], (0.07 + 0.12 * k) * SZ, (0.22 + 0.5 * k) * SZ * jit(), 5, cBone);
        if (i % 3 === 1 && k > 0.5) for (const sg of [-1, 1]) {
            const a = sg * 0.9;
            spike(parts, i, [Math.sin(a) * s.rx[i] * 0.95, Math.cos(a) * s.ry[i] * 0.95, 0], [Math.sin(a), Math.cos(a), -0.5], (0.05 + 0.07 * k) * SZ, (0.18 + 0.28 * k) * SZ * jit(), 4, cLight);
        }
    }
    // ── the club: rings of spikes, two big ones on top, the tip ──
    for (let q = 0; q < K.spikes.length; q++) {
        const [f, cnt, ln] = K.spikes[q], i = clamp(n - 1 - Math.round(K.len * (1 - f) / s.seg), 1, n - 2);
        for (let k = 0; k < cnt; k++) {
            const a = TAU * (k + 0.5 * (q % 2)) / cnt;
            spike(parts, i, [Math.sin(a) * s.rx[i] * 0.94, Math.cos(a) * s.ry[i] * 0.94, 0], [Math.sin(a), Math.cos(a), -0.2], 0.1 + 0.1 * ln, ln * jit(), 5, cBone);
        }
    }
    for (let q = 0; q < K.big; q++) {
        const i = clamp(n - 1 - Math.round(K.len * (0.55 - 0.3 * q) / s.seg), 1, n - 2);
        spike(parts, i, [0, s.ry[i] * 0.9, 0], [0, 1, -0.35], 0.27 * SZ, 0.95 * SZ, 6, cBone);
    }
    spike(parts, n - 2, [0, 0, 0], [0, 0, -1], Math.max(0.15, s.rx[n - 2]) * 0.95, K.tip, 6, cBone);
    // ── the rim spikes (their own bones, put at the hood's edge: they show only while it is open) ──
    const hoodN = Math.floor(H.len / s.seg);
    s.rimNodes = [];
    for (let k = 0; k < H.rim; k++) s.rimNodes.push(clamp(1 + Math.round(k * (hoodN - 2) / Math.max(1, H.rim - 1)), 1, hoodN));
    s.rimNodes.forEach((i, k) => {
        const sh = s.shape[i];
        for (const sg of [1, -1]) {
            const b = RIM0 + 2 * k + (sg > 0 ? 0 : 1);
            spike(parts, b, [0, 0, 0], [sg, 0.18, -0.5], 0.14 * SZ, H.rimLen * (0.55 + 0.5 * sh) * jit(), 5, cBone);
        }
    });
    // ── the skull marking on the back of the hood: crack lines (three layers, as the body's own cracks) on the nodes' own bones, so it follows the hood's bend and stretches with it ──
    const mW = H.markW / 2, mH = H.markH, md0 = H.mark * H.len - mH / 2, UP = [0, 1, 0];
    const cHalo = rgb(PAL.markHalo), cMid = rgb(PAL.crack), cCore = rgb(PAL.markCore);
    const place = (X, Z, off) => {                                                 // a point of the marking's plane (X across, Z along from the head end) -> a node and its local position
        const d = clamp(md0 + Z, 0.01, hoodN * s.seg - 0.01), i = clamp(Math.round(d / s.seg), 0, hoodN), Wi = Math.max(0.3, H.w * s.shape[i]), f = clamp(X / Wi, -0.97, 0.97);
        return [i, [f * s.rx[i], s.ry[i] * Math.sqrt(1 - f * f) + off / (1 - 0.75 * s.thin[i] * (1 - H.thin)), i * s.seg - d]];
    };
    const flat = (a, b, c, col, off, d4) => {                                       // a quad / triangle of the plane, facing up the back
        const pts = d4 ? [a, b, c, d4] : [a, b, c];
        const A = pts.map(p => place(p[0], p[1], off));
        const ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - a[0], vz = c[1] - a[1];
        const rev = (uz * vx - ux * vz) > 0;                                        // (the local z runs toward the head: the plane's orientation is flipped)
        const tr = (p, q, r) => { for (const w of rev ? [p, r, q] : [p, q, r]) vert(glow, w[0], w[1], UP, col); };
        tr(A[0], A[1], A[2]); if (d4) tr(A[0], A[2], A[3]);
    };
    const ribbon = (poly, closed, wd, col, off) => {
        const n = poly.length, P = [];
        for (let k = 0; k < (closed ? n : n - 1); k++) {
            const a = poly[k], b = poly[(k + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]), q = Math.max(1, Math.ceil(l / 0.3));
            for (let j = 0; j < q; j++) P.push([lerp(a[0], b[0], j / q), lerp(a[1], b[1], j / q)]);
        }
        if (!closed) P.push(poly[n - 1]);
        const m = P.length, Lf = [], Rt = [];
        for (let k = 0; k < m; k++) {
            const a = !closed && k === 0 ? P[0] : P[(k + m - 1) % m], b = !closed && k === m - 1 ? P[m - 1] : P[(k + 1) % m];
            const tx = b[0] - a[0], tz = b[1] - a[1], tl = Math.hypot(tx, tz) || 1, nx = -tz / tl * wd / 2, nz = tx / tl * wd / 2;
            Lf.push([P[k][0] + nx, P[k][1] + nz]); Rt.push([P[k][0] - nx, P[k][1] - nz]);
        }
        for (let k = 0; k < (closed ? m : m - 1); k++) { const k2 = (k + 1) % m; flat(Lf[k], Rt[k], Rt[k2], col, off, Lf[k2]); }
    };
    const fill = (poly, col, off, sc) => {
        let cx = 0, cz = 0; for (const p of poly) { cx += p[0]; cz += p[1]; } cx /= poly.length; cz /= poly.length;
        const q = poly.map(p => [cx + (p[0] - cx) * sc, cz + (p[1] - cz) * sc]);
        for (let k = 0; k < q.length; k++) flat([cx, cz], q[k], q[(k + 1) % q.length], col, off);
    };
    const toP = pl => pl.map(p => [p[0] * mW, p[1] * mH]), mir = pl => pl.map(p => [-p[0], p[1]]);
    const layers = [[0.34, cHalo, 0.09], [0.17, cMid, 0.12], [0.06, cCore, 0.15]];
    for (const [wd, col, off] of layers) {
        ribbon(toP(SK_OUT), true, wd, col, off);
        ribbon(toP(SK_TEETH), false, wd, col, off); ribbon(toP(SK_SUT), false, wd, col, off);
        for (const e of [SK_EYE, mir(SK_EYE)]) ribbon(toP(e), true, wd, col, off);
        ribbon(toP(SK_NOSE), true, wd, col, off);
    }
    for (const e of [SK_EYE, mir(SK_EYE)]) { fill(toP(e), cMid, 0.13, 1); fill(toP(e), cCore, 0.16, 0.5); }                  // the eyes and the nose filled
    fill(toP(SK_NOSE), cMid, 0.13, 1); fill(toP(SK_NOSE), cCore, 0.16, 0.45);
    // ── labfix1: the crown ridge: glowing cracks down the skull between the brows, three layers (a halo, the orange line, a hot core) as the hood's marking, each a flat strip hugging the head's top (the
    //    crown plate or the skull's own top, whichever is higher there) so it follows the head's bone and the jaw's hinge never moves it ──
    if (hsOn) {
        const lerpAt = (zs, f, z) => { let i = 0; while (i < zs.length - 2 && z > zs[i + 1]) i++; return [i, clamp((z - zs[i]) / (zs[i + 1] - zs[i]), 0, 1)]; };
        const skullY = (x, z) => {                                                       // the top of the loft's ring at z (linear between the stations), at x across
            const [i, q] = lerpAt(ST.map(a => a[0] * sl), null, z), a = skull[i], b = skull[i + 1], P = j => [lerp(a[j][0], b[j][0], q), lerp(a[j][1], b[j][1], q)];
            const t0 = P(7), t1 = P(0), s1 = P(1), s7 = P(6), ax = Math.abs(x);
            if (ax <= t1[0]) return t1[1];
            const e = x > 0 ? s1 : s7, f = clamp((ax - t1[0]) / Math.max(1e-6, Math.abs(e[0]) - t1[0]), 0, 1);
            return lerp(t1[1], e[1], f);
        };
        const crownZ = CROWN_Z;
        const crownY = (x, z) => {                                                       // the crown plate's top at (x, z), or -Infinity outside it
            if (z < crownZ[0] || z > crownZ[crownZ.length - 1]) return -Infinity;
            const [i, q] = lerpAt(crownZ, null, z), w = lerp(crown[i][3][0], crown[i + 1][3][0], q), y0 = lerp(crown[i][0][1], crown[i + 1][0][1], q), y1 = lerp(crown[i][1][1], crown[i + 1][1][1], q);
            const ax = Math.abs(x); if (ax > w) return -Infinity;
            return ax <= w * 0.45 ? y1 : lerp(y1, y0, (ax - w * 0.45) / (w * 0.55));
        };
        const browZ = BROW.map(r => r[0]), browP = BROW.map(r => [r[1], r[2], r[3]]);         // (the brow ridge's stations: x in, x out, y top)
        const browY = (x, z) => {                                                          // the brow ridge's top at (x, z), or -Infinity beside / past it
            if (z < browZ[0] || z > browZ[2]) return -Infinity;
            const [i, q] = lerpAt(browZ, null, z), xi = lerp(browP[i][0], browP[i + 1][0], q), xo = lerp(browP[i][1], browP[i + 1][1], q), yt = lerp(browP[i][2], browP[i + 1][2], q), ax = Math.abs(x);
            return ax < xi || ax > xo ? -Infinity : yt - 0.2 * (ax - xi) / (xo - xi);
        };
        const topY = (x, z) => Math.max(skullY(x, z), crownY(x, z), browY(x, z));
        const strip = (line, wd, col, lift) => {
            const P = [];
            for (let k = 0; k < line.length - 1; k++) {
                const a = line[k], b = line[k + 1], q = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25));
                for (let j = 0; j < q; j++) P.push([lerp(a[0], b[0], j / q), lerp(a[1], b[1], j / q)]);
            }
            P.push(line[line.length - 1]);
            const Lf = [], Rt = [];
            for (let k = 0; k < P.length; k++) {
                const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], tx = b[0] - a[0], tz = b[1] - a[1], tl = Math.hypot(tx, tz) || 1, nx = -tz / tl * wd / 2, nz = tx / tl * wd / 2;
                const l = [P[k][0] + nx, P[k][1] + nz], r = [P[k][0] - nx, P[k][1] - nz];
                Lf.push([l[0], topY(l[0], l[1]) + lift, l[1]]); Rt.push([r[0], topY(r[0], r[1]) + lift, r[1]]);
            }
            const up = (a, b, c) => { const nn = faceN(a, b, c); if (nn[1] < 0) tri(glow, HEAD, a, c, b, col); else tri(glow, HEAD, a, b, c, col); };
            for (let k = 0; k < P.length - 1; k++) { up(Lf[k], Rt[k], Rt[k + 1]); up(Lf[k], Rt[k + 1], Lf[k + 1]); }
        };
        for (const [wd, key, lift] of HS.RIDGE.layers) {
            const col = rgb(PAL[key]);
            strip(HS.RIDGE.main, wd, col, lift);
            for (const br of HS.RIDGE.side) strip(br, wd * 0.8, col, lift);
            for (const br of HS.RIDGE.side) strip(br.map(p => [-p[0], p[1]]), wd * 0.8, col, lift);      // (the branches on both sides, so the ridge is mirrored)
        }
    }
    // ── the ink: the tube's hull is made; the pieces' own ──
    append(hull, inflate(parts, 0.045));
    if (hsOn) { append(skin, hs); append(hull, inflate(hs, 0.045)); }
    return { skin, parts, glow, hull, RIM0 };
}
const geoFrom = (g, colour, uv) => {
    const n = g.B.length, geo = new TH.BufferGeometry(), si = new Uint16Array(4 * n), sw = new Uint8Array(4 * n);
    geo.setAttribute('position', new TH.BufferAttribute(new Float32Array(g.P), 3));
    geo.setAttribute('normal', new TH.BufferAttribute(new Float32Array(g.Q), 3));
    if (colour) geo.setAttribute('color', new TH.BufferAttribute(new Float32Array(g.C), 3));
    if (uv) geo.setAttribute('uv', new TH.BufferAttribute(new Float32Array(g.U), 2));
    for (let i = 0; i < n; i++) { si[4 * i] = g.B[i]; sw[4 * i] = 255; }
    geo.setAttribute('skinIndex', new TH.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new TH.Uint8BufferAttribute(sw, 4, true));
    return geo;
};

// ── the batch: four skinned meshes on one skeleton whose bones are written from the pose when the renderer asks ──
let _H = null, _J = null, _R = null, _T = null, _K = null;
function batch(s, G) {
    const nb = s.N + 2 + 2 * s.rimNodes.length, M = s.mats;
    const proxies = []; for (let i = 0; i < nb; i++) proxies.push({ matrixWorld: new TH.Matrix4() });
    const skel = new TH.Skeleton(proxies, proxies.map(() => new TH.Matrix4()));
    skel.update = () => refresh(s);
    skel.computeBoneTexture();
    if (!_H) { _H = new TH.Matrix4(); _J = new TH.Matrix4(); _R = new TH.Matrix4(); _T = new TH.Matrix4(); _K = new TH.Matrix4(); }
    const mesh = (geo, mat, name) => {
        const m = new TH.SkinnedMesh(geo, mat);
        m.bindMode = TH.DetachedBindMode; m.skeleton = skel; m.name = name; m.userData.batch = true;
        return m;
    };
    const ge = { skin: geoFrom(G.skin, true, true), parts: geoFrom(G.parts, true, false), glow: geoFrom(G.glow, true, false), hull: geoFrom(G.hull, false, false) };
    const B = { skel, at: -1, geos: ge, sphere: new TH.Sphere(), nb, tris: 0 };
    B.skin = mesh(ge.skin, M.skin, 'cobra-skin'); B.parts = mesh(ge.parts, M.parts, 'cobra-parts');
    B.glow = mesh(ge.glow, M.glow, 'cobra-glow'); B.hull = mesh(ge.hull, M.hull, 'cobra-ink'); B.hull.userData.hull = true;
    B.skin.castShadow = B.skin.receiveShadow = B.parts.castShadow = B.parts.receiveShadow = true;
    B.meshes = [B.skin, B.parts, B.glow, B.hull];
    for (const m of B.meshes) { m.boundingSphere = B.sphere; m.frustumCulled = true; }
    ge.skin.addEventListener('dispose', () => skel.dispose());
    B.tris = (G.skin.B.length + G.parts.B.length + G.glow.B.length + G.hull.B.length) / 3;
    s.batch = B;
    s.root.add(...B.meshes);
    bound(s);
    refresh(s);
}
// the sphere the batch is culled by, in s.root's frame: round the nodes, out by the head, the hood's width, the spikes
function bound(s) {
    const p = s.F.p, S = s.batch.sphere;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < 3 * s.N; i += 3) {
        const x = p[i], y = p[i + 1], z = p[i + 2];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    S.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    S.radius = 0.5 * len3(x1 - x0, y1 - y0, z1 - z0) + s.HL + s.C.HOOD.w + 2;
}
// the bones now (when the pose changed since: the renderer's skeleton.update asks)
function refresh(s) {
    const B = s.batch;
    if (!B || B.at === s.posed) return;
    B.at = s.posed;
    const arr = B.skel.boneMatrices, F = s.F, p = F.p, t = F.t, u = F.u, l = F.l, sx = s.sx, sy = s.sy, n = s.N, P = s.o || DEF;
    for (let i = 0; i < n; i++) {
        const o = 16 * i, j = 3 * i, a = sx[i], b = sy[i];
        arr[o] = l[j] * a; arr[o + 1] = l[j + 1] * a; arr[o + 2] = l[j + 2] * a; arr[o + 3] = 0;
        arr[o + 4] = u[j] * b; arr[o + 5] = u[j + 1] * b; arr[o + 6] = u[j + 2] * b; arr[o + 7] = 0;
        arr[o + 8] = t[j]; arr[o + 9] = t[j + 1]; arr[o + 10] = t[j + 2]; arr[o + 11] = 0;
        arr[o + 12] = p[j]; arr[o + 13] = p[j + 1]; arr[o + 14] = p[j + 2]; arr[o + 15] = 1;
    }
    // the head: turned the way the neck goes (yaw), its pitch (never steeply up; the pose's look is in the neck's own tilt); the jaw hinged under it
    if (t[0] * t[0] + t[2] * t[2] > 1e-6) s.hy = Math.atan2(t[0], t[2]);
    const pitch = clamp(-Math.asin(clamp(t[1], -1, 1)), -0.3, 1.2), cy = Math.cos(s.hy), sn = Math.sin(s.hy), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const e = _H.elements;
    e[0] = cy; e[1] = 0; e[2] = -sn; e[3] = 0; e[4] = sn * sp; e[5] = cp; e[6] = cy * sp; e[7] = 0; e[8] = sn * cp; e[9] = -sp; e[10] = cy * cp; e[11] = 0;
    e[12] = p[0]; e[13] = p[1]; e[14] = p[2]; e[15] = 1;
    _H.toArray(arr, 16 * n);
    _J.makeTranslation(0, -0.3, 0).multiply(_R.makeRotationX(P.jaw * 1.0)).multiply(_T.makeTranslation(0, 0.3, 0));
    _K.multiplyMatrices(_H, _J).toArray(arr, 16 * (n + 1));
    // the rim spikes: at the hood's edge; folded they are never gone (round 3): at HOOD.foldSpike of their size, swung back along the neck by HOOD.lay, standing up as the hood opens
    const rim = s.rimNodes, H = s.C.HOOD, op = smooth(clamp(P.hood < 0 ? s.C.HOOD_REST : P.hood, 0, 1)), g = lerp(H.foldSpike, 1, op), th = (1 - op) * H.lay, cs = Math.cos(th) * g, sn2 = Math.sin(th) * g;
    for (let k = 0; k < rim.length; k++) {
        const i = rim[k], j = 3 * i;
        for (let q = 0; q < 2; q++) {
            const o = 16 * (n + 2 + 2 * k + q), sg = q === 0 ? 1 : -1, w = sg * s.rx[i] * sx[i] * 0.97, a = sg * sn2;     // (the frame turned about the up axis, the other way on the other side: l' = l cos - t sin, t' = l sin + t cos)
            arr[o] = l[j] * cs - t[j] * a; arr[o + 1] = l[j + 1] * cs - t[j + 1] * a; arr[o + 2] = l[j + 2] * cs - t[j + 2] * a; arr[o + 3] = 0;
            arr[o + 4] = u[j] * g; arr[o + 5] = u[j + 1] * g; arr[o + 6] = u[j + 2] * g; arr[o + 7] = 0;
            arr[o + 8] = t[j] * cs + l[j] * a; arr[o + 9] = t[j + 1] * cs + l[j + 1] * a; arr[o + 10] = t[j + 2] * cs + l[j + 2] * a; arr[o + 11] = 0;
            arr[o + 12] = p[j] + l[j] * w; arr[o + 13] = p[j + 1] + l[j + 1] * w; arr[o + 14] = p[j + 2] + l[j + 2] * w; arr[o + 15] = 1;
        }
    }
    if (B.skel.boneTexture) B.skel.boneTexture.needsUpdate = true;
}

// ── making one, posing it ──
function mats() {
    const T2 = textures();
    return {
        skin: new TH.MeshLambertMaterial({ map: T2.alb, emissiveMap: T2.emi, emissive: 0xffffff, emissiveIntensity: 1, vertexColors: true, flatShading: true }),
        parts: new TH.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
        glow: new TH.MeshBasicMaterial({ vertexColors: true }),
        hull: new TH.MeshBasicMaterial({ color: PAL.ink, side: TH.BackSide }),
    };
}
function build(o) {
    if (!TH) throw new Error('cobra.js: build needs THREE');
    return quiet(() => {
        const s = rig(N);
        s.root = new TH.Group(); s.root.name = 'cobra';
        s.mats = mats(); s.hy = 0; s.pulse = 1; s.batch = null;
        const G = geometry(s);
        poseCore(s, 0, animCore('idle', 0));
        batch(s, G);
        pose(s, 0, animCore('idle', 0));
        return s;
    });
}
// one pose: o = Cobra.anim(name, t) (or any { rear, hood, strike, swipe, aim, jaw, look }; missing ones as DEF), ts the clock
function pose(s, ts, o) {
    poseCore(s, ts, o);
    const ph = 0.5 + 0.5 * Math.sin(TAU * ts / N.PULSE.per);
    s.pulse = lerp(N.PULSE.lo, N.PULSE.hi, ph);
    if (s.mats) { s.mats.skin.emissiveIntensity = s.pulse; s.mats.glow.color.setScalar(0.8 + 0.2 * ph); }
    if (s.batch) bound(s);
    return s;
}
// cobraplay: one pose between the coil and a head trail (poseTrailCore above), the glow pulsing as `pose` does
function poseTrail(s, ts, o, L) {
    poseTrailCore(s, ts, o, L);
    const ph = 0.5 + 0.5 * Math.sin(TAU * ts / N.PULSE.per);
    s.pulse = lerp(N.PULSE.lo, N.PULSE.hi, ph);
    if (s.mats) { s.mats.skin.emissiveIntensity = s.pulse; s.mats.glow.color.setScalar(0.8 + 0.2 * ph); }
    if (s.batch) bound(s);
    return s;
}
// the body laid on a head trail a caller gives (from the head joint back, DU apart: { n, x, y, z }), for a later fight
function follow(s, L, ts, o) {
    followCore(s, L, ts, o);
    const ph = 0.5 + 0.5 * Math.sin(TAU * ts / N.PULSE.per);
    s.pulse = lerp(N.PULSE.lo, N.PULSE.hi, ph);
    if (s.mats) { s.mats.skin.emissiveIntensity = s.pulse; s.mats.glow.color.setScalar(0.8 + 0.2 * ph); }
    if (s.batch) bound(s);
    return s;
}
function dispose(s) {
    if (s.root && s.root.parent) s.root.parent.remove(s.root);
    if (s.batch) for (const k in s.batch.geos) s.batch.geos[k].dispose();
    if (s.mats) for (const k in s.mats) s.mats[k].dispose();
    s.batch = null;
}
// its sizes (the pose is put back after): { length, thick, hoodW, rearTop, rearTurns, coilR, reach, slitherTop, club }
function measure(s) {
    const ts0 = s.ts, o0 = Object.assign({}, s.o), C = s.C, out = {};
    const L = newLine(s.lineN);
    for (let k = 0; k < L.n; k++) { L.x[k] = 0; L.y[k] = 0; L.z[k] = -k * C.DU; }
    followCore(s, L, 0, { hood: 1 });
    out.length = s.Lb + s.HL; out.thick = 2 * s.rxMax;
    out.hoodW = 0; out.hoodH = 0;
    for (let i = 0; i < s.N; i++) { out.hoodW = Math.max(out.hoodW, 2 * s.rx[i] * s.sx[i]); }
    out.hoodH = 2 * s.ry[1] * s.sy[1];
    out.club = { len: C.CLUB.len, w: 2 * C.CLUB.r };
    const top = () => { let h = 0; for (let i = 0; i < s.N; i++) h = Math.max(h, s.F.p[3 * i + 1] + s.ry[i] * s.sy[i]); return h; };
    poseCore(s, 0, { rear: 1 }); out.rearTop = top() + 0.75; out.rearTurns = s.rear.turns;
    let cr = 0; for (let i = 0; i < s.N; i++) cr = Math.max(cr, Math.sqrt((s.F.p[3 * i] - C.REAR.HAND * C.REAR.ELBOW) ** 2 + (s.F.p[3 * i + 2] + C.REAR.BZ) ** 2) + s.rx[i]);
    out.coilR = cr;
    poseCore(s, 0, { rear: 1, strike: 1 }); out.reach = s.F.p[2] + C.REAR.BZ + C.HEAD.L - 0.7; out.strikeTop = top();
    poseCore(s, 0, { rear: 0 }); out.slitherTop = top() + 0.75;
    poseCore(s, ts0, o0);
    return out;
}

Object.assign(core, { crossing, links, bend, anchors, facts });
const api = { N, core, hoodEase, geometry, rig, build, pose, poseTrail, follow, refresh, bound, anchors, facts, measure, dispose, crossing, links, bend, textures, anim: animCore, SEGS, DEF, PARTS: N.PARTS, CONDITIONS: N.CONDITIONS };
if (typeof window !== 'undefined') window.Cobra = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
