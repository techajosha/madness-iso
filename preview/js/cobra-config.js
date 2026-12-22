// cobra-config.js — the giant COBRA's every number and table (worker artcobra, 2026-12-20; SECONDARY art-direction test next to the Imugi; design note docs/design/cobra.md).
// The model is built in code (cobra.js): a chain of nodes that follows a centre line, a tube drawn through it, a wedge head, a hood that flares, spikes, a spiked tail club,
// glowing crack lines (a texture), glowing eyes and a skull marking on the back of the hood. Everything it is made of is here: sizes (m), the profile along the body, the
// hood, the rear-up pose (the coil, the column, the hook of the neck), the slither, the strike, the tail swipe, the animation timelines, the palette, the weak-spot table
// (`PARTS`: NAMES AND SHAPE ONLY, in the form p3monster-config.js reads for the Imugi; no tuning, nothing wired into the fight).
// Pure data: no THREE, no Math.random, no window use but the export. `check(c)` throws on a bad table and runs at load (the page fails loudly, like p3monster-config.js).
// Classic script: window.CobraCfg (and module.exports for Node: tests/cobra.js `pure` loads it in a bare Node). Frame: +Z ahead, +Y up, +X its left.
(function () {
'use strict';

const N = {
    ID: 'cobra',
    SWITCH: 'monster',            // ?monster=cobra shows it in the game (cobrashow.js); default OFF
    // ── size ──
    // ROUND 2 (2026-12-20; the user's review): the whole snake scaled up (about 1.4x: the raised head over a 3-storey villa), the head SMALL and narrow (1.2-1.5x the neck, a wedge),
    // the hood a wide flat fan (2.5-3x the neck), the neck one continuous curve whose turns are shared by every joint (NECK).
    L: 54,                        // m: snout to tail tip
    R: 1.4,                       // m: the body's half-width where it is thickest (2.8 m across: a Humvee's roof is 1.9)
    FLAT: 0.92,                   // half-height / half-width of the body
    HEAD: { L: 3.9, W: 2.7, H: 1.45 },   // m: the head's length, width, height (a narrow wedge skull + jaw; 1.25x the neck at its joint, under half of the open hood)
    SEG: 0.7,                     // m: about one link of the chain
    RING: 16,                     // the tube's sides (a vertex on its back line and one on its belly line)
    DU: 0.11,                     // m: the centre line's sample step
    INK_W: 0.07,                  // m: the ink hull's thickness (the dark outline; fits the planned ?look=toon)
    // half-width along the body: [s, × R] (s 0 at the head joint, 1 at the tail tip); the neck is nearly as thick as the body (0.78 R = 2.2 m at the head joint)
    PROF: [[0, 0.78], [0.05, 0.8], [0.12, 0.9], [0.28, 1], [0.55, 0.96], [0.7, 0.76], [0.82, 0.5], [0.92, 0.34], [1, 0.3]],
    // the tail club: the last `len` m thicken to a bulb of half-width `r` m (a mace of plates), its tip a point; `tip` m of it the last cone
    CLUB: { len: 4.2, r: 0.92, tip: 1.0, spikes: [[0.3, 6, 0.7], [0.55, 6, 0.85], [0.8, 5, 0.62]], big: 2 },   // spikes: [position along the club 0..1, how many round, length m]
    // ── the hood: nodes within `len` m of the head joint flare sideways (half-width `w` m at full) and flatten (× `thin` of their height); shape: [s along the hood, × w] ──
    HOOD: { len: 8.4, w: 3.3, thin: 0.34, shape: [[0, 0.55], [0.08, 0.88], [0.2, 1], [0.36, 0.95], [0.52, 0.78], [0.68, 0.52], [0.84, 0.24], [1, 0]], rim: 10, rimLen: 1.0,
            mark: 0.43, markW: 2.4, markH: 3.3,     // mark: where the skull marking sits (s along the hood), its width and height (m)
            fold: 0.2, foldSpike: 0.9, lay: 0.55 },  // round 3 (the hood NEVER vanishes): a hood of 0 is not shut, it is FOLDED: scaled by fold of the open one (1.4x the neck, flat), its rim spikes at foldSpike of their size and swung back by lay rad along the neck; 1 is the full fan
    // ── the neck (one continuous curve from the coil to the head): a turn of the head (aim, yaw) is spread over the joints, the more of it the nearer the head (YAW_END: the share of the neck, from its foot, by which the whole
    //    turn is made: above it the hook turns as one piece; each joint's share is capped by JOINT_MAX); the belly plates roll gradually over the TWIST_LEN m above where the body lies down (ROLL: the roll
    //    the belly needs at aim 0 and how it follows the yaw, so an unbounded sweep never wraps); the head's tilt (look) is shared too (LOOK_FROM: from this share of the neck up) ──
    NECK: { YAW_END: 0.85, TWIST_LEN: 10, JOINT_MAX: 0.45, LOOK_FROM: 0.3, ROLL: { a0: -1.5707963, k: -1 }, STEEP: 0.45, FLATT: 0.93 },
    // ── the rear-up pose: the head on a hooked neck over a column, the body in a coil round it, the tail out of the coil with its club up ──
    REAR: {
        H: 10.0,                  // m: the head joint's height above the ground (its centre line, over the body's own half-height): the raised head stands over a 3-storey villa (9.9)
        BZ: 2.6,                  // m: the column's distance behind the head (the hook's depth)
        ELBOW: 3.2,               // m: the bend radius where the column turns into the coil
        R0: 5.0, DR: 3.6,         // m: the coil's first radius, and how much it grows a turn (the body is 2.8 m across)
        HAND: 1,                  // +1 coils to its left (+X), -1 to its right
        K1: 3.2, K2: 3.6,         // m: the neck's Bézier handles (behind the head, over the column's foot)
        HEAD_DOWN: 0.3,          // the head looks this far down (tan)
        SWAY: { A: 0.75, per: 5.4, lag: 1.15 },       // the neck's lazy sway: m of side-to-side at the head, its period (s), how much the sway lags down the neck (rad over the neck)
        BOB: { A: 0.25, per: 3.1 },                   // the head's slow rise and fall (m, s)
        TAIL: { len: 12.5, relax: 5.6, curve: -0.057, rise: 3.8, riseFrom: 0.45, swing: 0.45 },   // the tail out of the coil: length (m), over how many m its curl relaxes, its later curve (1/m), how high its tip is held and from where (share of its length), the idle's wave (rad)
        TURNS_MAX: 0.95,          // the coil is never more than this many turns (it would meet itself)
    },
    // ── the slither: the body on a serpentine path, the front raised ──
    SLITHER: { A: 3.2, lam: 18, v: 4.4, lift: 3.4, liftLen: 8.5, hoodHold: 0.0 },
    // ── the strike (strike: -1 wind-up .. 0 idle .. 1 at the target) ──
    STRIKE: { reach: 13, low: 2.7, windBack: 1.1, windUp: 1.3, windMax: 0.35, k1: 3.6, k2: -0.8, down: 0.55, over: 6.0, overW: 0.9 },   // reach: the head's distance from the column's axis at the target (m), its height there; the wind-up pulls the head back / up; k1 / k2: the neck straightens (Bézier handles); over: the height of a strike over the coil (the aim toward it, within overW rad)
    // ── the tail swipe (swipe: -1 .. 0 .. 1): the tail's heading turned by this much at its tip, more toward the tip ──
    SWIPE: { angle: 1.7, ramp: 1.4 },
    // ── animation timelines: the demo's states and what the game's later jobs can reuse (Cobra.anim(name, t)) ──
    ANIM: {
        idle:    { period: 6.4 },
        turn:    { period: 13, lead: 1.5, sweep: 6.0, hold: 1.0, back: 3.0, aim: 1.5707963 },   // the proof of the neck: the head looks -aim .. +aim (180 degrees at the default) slowly, holds, comes back (not in the cycle)
        proof:   { period: 17.7 },       // the turn (13 s), then a strike (4.6 s): the clip that proves the neck and the strike
        flare:   { period: 4.2, rise: 0.4, hold: 1.8, fall: 0.5 },
        strike:  { period: 4.7, wind: 0.9, lunge: 0.28, hold: 0.55, recover: 1.1 },
        swipe:   { period: 4.4, wind: 0.8, sweep: 0.35, hold: 0.3, recover: 1.0 },
        slither: { period: 8 },
        cycle:   { order: ['idle', 'flare', 'strike', 'swipe', 'slither'], lead: 1.2, blend: 1.4 },   // each state runs for `reps` of its period (below); `blend` s to rear up / lie down
        reps:    { idle: 1, flare: 1, strike: 1, swipe: 1, slither: 1 },
    },
    HOOD_REST: 0.05,              // how far the hood is open (0 folded .. 1 the full fan) when it is calm: the folded hood, a touch open
    HOOD_BREATH: { a: 0.05, per: 3.2 },   // the calm hood's breath (a: how much, per: s; the idle's 6.4 s and the turn's 13 s hold a whole number of them: no pop at a state's end)
    HOOD_BLEND: 0.4,              // s: folded <-> flared takes this long (0.3-0.5), in the timelines and in Cobra.hoodEase
    HOOD_REAR_MIN: 0.8,           // the hood counts as "flared" from here (the exposure condition)
    // ── the look: dark stone-grey / brown plates, cream belly plates, glowing orange crack lines (a slow pulse), glowing eyes, a skull marking on the back of the hood ──
    PAL: {
        plate: 0x4a443e, plateLight: 0x625a50, plateDark: 0x343029, edge: 0x1f1a17,
        belly: 0xcdc09f, bellyEdge: 0x8d8167, bone: 0xa3947b, boneDark: 0x6d6352, club: 0x6b4a40, clubDark: 0x4a322c, teeth: 0xf1ead8,
        crack: 0xff7a14, crackHot: 0xffc44a, markCore: 0xffa23a, markHalo: 0x8e3a0c, eye: 0xffb23a, mouth: 0xff6a12, ink: 0x221c1a,
    },
    // labfix1 (2026-12-22; the planner's LAB review: "the head is flat grey next to a glowing body"): the head's plates are made of the BODY'S OWN skin (the scale texture and the glowing crack map, the same
    // material that pulses with the body), not flat vertex colour: the skull, crown, brows, cheeks and the jaw go into the `cobra-skin` mesh with planar texture coordinates (by each face's dominant axis:
    // top = x,z; a side = y,z; front / back = x,y; the u range stays inside -0.4..0.4 of the texture so no face lands on the cream belly band at u 0.5), tinted by `TINT` (a multiple of the plate
    // colour, so the crown stays paler, the brows bone-grey and the cheeks and jaw darker as before), and a crown ridge of glowing cracks (a halo, the orange line, a hot core: the hood marking's
    // three layers) runs from the brow back along the skull between the horns. `ON: false` is the flat head of main (the plates in `cobra-parts`); `?cobrahead=flat` does it for one page.
    HEADSKIN: {
        ON: true,
        CELL: 0.6,                // m: a scale plate across on the head (the body's is TEX.circ / TEX.cells = 0.75: the head is small, so its plates are a little smaller)
        TINT: { skull: 1.0, crown: 1.3, brow: 1.4, cheek: 0.75, jaw: 0.75 },   // × the texture's plate colour, by piece (the old flat colours were PAL.plate × 1, plateLight, boneDark, plateDark)
        // the crown ridge: crack lines on the skull's top between the brows: [x, z] points of the head's frame (z ahead of the joint, x across), jagged on purpose; each layer = [width m, colour key of PAL, lift m]
        RIDGE: {
            main: [[0, -0.2], [0.14, 0.15], [-0.1, 0.55], [0.12, 0.95], [-0.08, 1.35], [0.1, 1.75], [0, 2.2], [0.05, 2.5]],
            side: [[[0.12, 0.95], [0.42, 1.12], [0.55, 1.45]], [[-0.1, 0.55], [-0.38, 0.72], [-0.5, 1.02]], [[0.1, 1.75], [0.3, 1.95], [0.36, 2.15]], [[-0.08, 1.35], [-0.34, 1.55]]],
            layers: [[0.2, 'markHalo', 0.06], [0.1, 'crack', 0.09], [0.04, 'markCore', 0.12]],
        },
    },
    PULSE: { per: 3.4, lo: 0.62, hi: 1.0 },       // the glow's slow pulse: period (s), the emissive's low and high
    TEX: { size: 512, circ: 6, cells: 8, rows: 6, belly: 0.085, bars: 8, cracks: 0.36, seed: 0xc0b7a },   // the scale texture: pixels, the ring it covers (m), hex cells across it and rows in a repeat (the repeat is rows x 0.866 x circ / cells m long), the belly band half-width (of the ring), cross bars a repeat, the share of cell edges that glow, its seed
    // ── the weak spots (names and shape only, the shape p3monster-config.js's IMUGI.PARTS reads; no tuning: dmg / effect / reach are placeholders for a later job) ──
    CONDITIONS: {
        reared:   { fact: 'rear', op: '>=', v: 0.8 },       // 0..1: how far it is reared up (f.rear)
        flared:   { fact: 'hood', op: '>=', v: 0.8 },       // 0..1: the hood's spread
        tail_up:  { fact: 'tailUp', op: '>=', v: 0.8 },     // m: how far its tail tip is lifted
        reeling:  { fact: 'state', op: 'in', v: ['stagger', 'fallen'] },
        striking: { fact: 'state', op: 'in', v: ['strike', 'lunge'] },
        gone:     { fact: 'dead', op: '==', v: true },
    },
    PARTS: {
        head:   { weak: true,  node: 'head', dmg: 1,   dmgWhen: [], exposedWhen: ['reared', 'striking', 'reeling'], effect: [{ kind: 'stagger', ticks: 75 }], reach: 0 },
        hood_mark: { weak: true, node: 'mark', dmg: 1.5, dmgWhen: [], exposedWhen: ['flared'], effect: [{ kind: 'stagger', ticks: 75 }], reach: 0 },
        neck:   { weak: false, node: [4, 19], dmg: 0.4, dmgWhen: [], exposedWhen: ['reared'], bare: 0.3, effect: [], reach: 0 },
        coils:  { weak: false, node: [24, 52], dmg: 0.12, dmgWhen: [], exposedWhen: [], bare: 0, effect: [], reach: 0 },
        tail_club: { weak: true, node: 'club', dmg: 1, dmgWhen: [], exposedWhen: ['tail_up', 'reeling'], effect: [{ kind: 'weaken', move: 'swipe' }], reach: 8 },
    },
    // ── cobrahit (worker cobrahit, 2026-12-22; the user: "hit boxes of the cobra are not great"): the HIT VOLUMES, what a bullet and the aim see of the body ──
    // One swept ellipse a link of the spine (the visible tube's own ring: rx · the hood's scale, ry · its flattening, + GROW), an end cap, the head's own
    // skull + jaw shapes in the head's frame; metres, the cobra's frame; cobra.js `hitPrep` reads this table. No damage number is here: WHERE a hit lands only.
    HIT: {
        GROW: 0.1,            // every ring's two semi-axes grown by this (the 16-gon's corners, the scales' relief, a flat-shaded edge)
        UP: 0.22,             // the dorsal spikes: the top semi-axis grown this much more on the links from the hood's end back (the spikes' base, a quarter of their length)
        CAP: 0.6,             // a link's end cap: its semi-axis along the body, this much of the smaller ring semi-axis there (no gap on the outside of a bend)
        HEAD: { x: 0.2, top: 0.3, bot: 0.12, front: 0.15, back: 0.45 },   // the skull's pads: sideways (brow, cheek plates), over (crest, horns), under, past the snout, behind (crest and horn roots)
        JAW: 0.1,             // the lower jaw's pad all round
        STEP: 0.12,           // a ray's march (m) through a link's volume, then BISECT halvings of the last step
        BISECT: 7,
        SNAP: 1.4,            // aim: how far (m) a mouse ray may pass the visible body and still snap onto it
        VISIBLE: 0.6,         // aim: a part counts as the first thing in the line of fire when the first volume on it is within this many metres of the part's own point
    },
    // ── cobrahit, part 2 (the user, planner note 0220: "the Imugi had much better hit boxes and movements than the cobra"): the body FOLLOWS the head's path, never whips ──
    // The Imugi's body is a chain on the head's trail: every link keeps its length and no node ever moves faster than the head leads it. The cobra's slither already is that (the same trail);
    // what was not: the settle and the unsettle blended the whole 50 m between the trail and the coil, so the tail swept through the air at up to 70 m/s (1.1 m a tick, 30 % stretched links),
    // and the reared coil turned rigidly about its column the moment its target moved a degree. `poseTrail` now holds the line it drew where it stands in the world and lets every node
    // move toward where the pose wants it by at most V a tick (the head and its neck lead), by blending its headings (every link keeps its length) with the head put where the pose has it. Metres, per 1/60 s tick.
    FOLLOW: {
        V: 0.4,               // the most a node's place changes shape a tick (30 m/s; sliding along the path with the head is free) while it slithers, settles, unsettles or turns: the old tail swept at 70 m/s, the Imugi's head rushing does 15
        V_OUT: 1.0,           // (0.9 until the hunt speed went 5.0 > 6.5 m/s: 0.9 then bends the unsettle 90°, 1.0 holds it at 84°) the same while it unwinds back onto its trail (unsettle, hunt): the coil has the whole way to cover, held tighter it would trail knotted behind the head
        FREE: 12,             // metres from the head: the head and its neck lead (the neck is nodes 4-19, about 3-13 m down): only the coil and the tail trail
        JUMP: 10,             // the head stands this many metres from where the held line had it (put down somewhere else): no holding back, the line starts afresh
        NECK_FIRST: 0.55,     // the reared coil turns to face its target only once the target is past this share of the neck's reach (the bearing the neck turns the head to): the neck bends first
        NECK_EASE: 0.2,       // and the coil's turn builds up over this share of the reach past that (no start-stop)
    },
};

// ── the check: a bad table fails the page loudly ──
const isNum = v => typeof v === 'number' && isFinite(v);
const incr = P => Array.isArray(P) && P.length >= 2 && P.every((p, i) => Array.isArray(p) && p.length === 2 && isNum(p[0]) && isNum(p[1]) && p[1] >= 0 && (!i || p[0] > P[i - 1][0])) && P[0][0] === 0 && P[P.length - 1][0] === 1;
function check(c) {
    const fail = m => { throw new Error('cobra-config: ' + m); };
    if (!(c.L > 10 && c.R > 0.3 && c.FLAT > 0.5 && c.FLAT <= 1.3)) fail('L > 10, R > 0.3, 0.5 < FLAT <= 1.3');
    if (!(c.HEAD.L > 1 && c.HEAD.W > 0.5 && c.HEAD.H > 0.3 && c.HEAD.L < c.L / 4)) fail('HEAD: L, W, H > 0 and L under a quarter of the length');
    if (!(c.SEG > 0.1 && c.SEG <= c.R)) fail('SEG in (0.1, R] (a link no longer than the body is thick)');
    if (!(Number.isInteger(c.RING) && c.RING >= 8 && c.RING % 2 === 0 && c.RING <= 40)) fail('RING: an even integer in 8..40 (a vertex on the belly line)');
    if (!(c.DU > 0.01 && c.DU <= c.SEG / 2 && c.INK_W > 0 && c.INK_W < 0.2)) fail('DU in (0.01, SEG/2], INK_W in (0, 0.2)');
    if (!incr(c.PROF)) fail('PROF: [[0, k] … [1, k]], s increasing, k >= 0');
    if (!(c.CLUB.len > 0.5 && c.CLUB.r > 0.1 && c.CLUB.tip > 0 && c.CLUB.tip < c.CLUB.len)) fail('CLUB: len > 0.5, r > 0.1, 0 < tip < len');
    for (const k of c.CLUB.spikes) if (!(k.length === 3 && k[0] >= 0 && k[0] <= 1 && Number.isInteger(k[1]) && k[1] >= 2 && k[2] > 0)) fail('CLUB.spikes: [0..1, count >= 2, length > 0]');
    const H = c.HOOD;
    if (!(H.len > 1 && H.w > c.R && H.thin > 0.15 && H.thin <= 1 && Number.isInteger(H.rim) && H.rim >= 0 && H.mark >= 0 && H.mark <= 1)) fail('HOOD: len > 1, w > R, 0.15 < thin <= 1, rim an integer >= 0, mark 0..1');
    if (!incr(H.shape) || H.shape[H.shape.length - 1][1] !== 0) fail('HOOD.shape: [[0, k] … [1, 0]]');
    const R = c.REAR;
    if (!(R.H > 2 && R.BZ > 0 && R.ELBOW >= 1.2 * c.R && R.R0 >= 2.2 * c.R && R.DR >= 2.2 * c.R && (R.HAND === 1 || R.HAND === -1))) fail('REAR: H > 2, BZ > 0, ELBOW >= 1.2 R (a bend the body can make), R0 and DR >= 2.2 R (the coil clear of the column and of itself), HAND +-1');
    if (!(R.TURNS_MAX > 0.2 && R.TURNS_MAX <= 1 && R.TAIL.len > c.CLUB.len + 1 && R.TAIL.relax > 0 && R.TAIL.riseFrom >= 0 && R.TAIL.riseFrom < 1)) fail('REAR: 0.2 < TURNS_MAX <= 1 (a turn on from there meets itself), TAIL.len > CLUB.len + 1, TAIL.relax > 0, 0 <= TAIL.riseFrom < 1');
    if (!(c.SLITHER.A > 0 && c.SLITHER.lam > 4 * c.R && c.SLITHER.v >= 0 && c.SLITHER.lift >= 0 && c.SLITHER.liftLen > 0)) fail('SLITHER: A > 0, lam > 4 R, v >= 0, lift >= 0, liftLen > 0');
    const S = c.STRIKE;
    if (!(S.reach > 2 && S.low >= 0 && S.windMax > 0 && S.windMax <= 1 && S.over >= S.low && S.overW > 0)) fail('STRIKE: reach > 2, low >= 0, 0 < windMax <= 1, over >= low, overW > 0');
    const NK = c.NECK;
    if (!(NK.YAW_END > 0.2 && NK.YAW_END <= 1 && NK.TWIST_LEN > 2 && NK.JOINT_MAX > 0.05 && NK.JOINT_MAX < 1.2 && NK.LOOK_FROM >= 0 && NK.LOOK_FROM < 1 && isNum(NK.ROLL.a0) && (NK.ROLL.k === 1 || NK.ROLL.k === -1) && NK.STEEP > 0.15 && NK.STEEP < NK.FLATT && NK.FLATT < 1)) fail('NECK: 0.2 < YAW_END <= 1, TWIST_LEN > 2 m, JOINT_MAX in (0.05, 1.2) rad, 0 <= LOOK_FROM < 1, ROLL { a0, k: +-1 }, 0.15 < STEEP < FLATT < 1');
    // the proportions the user asked for (2026-12-20): a small narrow head (1.15-1.55x the neck at the head joint), the open hood a fan 2.5-3.3x the neck's width and clearly wider than the head
    const neckW = 2 * c.R * c.PROF[0][1];
    if (!(c.HEAD.W >= 1.15 * neckW && c.HEAD.W <= 1.55 * neckW)) fail('HEAD.W must be 1.15-1.55x the neck at the head joint (2 R PROF[0]): ' + c.HEAD.W + ' vs ' + neckW.toFixed(2));
    if (!(2 * H.w >= 2.5 * neckW && 2 * H.w <= 3.3 * neckW && 2 * H.w >= 2.3 * c.HEAD.W)) fail('the open hood (2 HOOD.w) must be 2.5-3.3x the neck and at least 2.3x the head');
    for (const k of ['idle', 'turn', 'proof', 'flare', 'strike', 'swipe', 'slither']) if (!(c.ANIM[k] && c.ANIM[k].period > 0)) fail('ANIM.' + k + '.period > 0');
    for (const k of c.ANIM.cycle.order) if (!c.ANIM[k] || !(c.ANIM.reps[k] > 0)) fail('ANIM.cycle.order names an unknown state ' + k);
    if (!(c.HOOD_REST >= 0 && c.HOOD_REST <= 1 && c.HOOD_REAR_MIN > 0 && c.HOOD_REAR_MIN <= 1)) fail('HOOD_REST, HOOD_REAR_MIN in 0..1');
    // round 3 (the user, 2026-12-21: the neck fins must never vanish): the hood is always there, folded at 0, the calm hood a touch open, the blend 0.3-0.5 s
    if (!(H.fold >= 0.1 && H.fold <= 0.35 && H.foldSpike >= 0.4 && H.foldSpike <= 1 && H.lay >= 0 && H.lay <= 1.4)) fail('HOOD: fold 0.1..0.35 (the folded hood is a visible 1.3-1.6x the neck), foldSpike 0.4..1, lay 0..1.4 rad');
    if (!(c.HOOD_REST >= 0 && c.HOOD_REST <= 0.12 && c.HOOD_BREATH.a >= 0 && c.HOOD_BREATH.a <= 0.06 && c.HOOD_BREATH.per > 0 && c.HOOD_REST + c.HOOD_BREATH.a <= 0.12)) fail('HOOD_REST 0..0.12 and HOOD_BREATH.a <= 0.06 (the calm hood stays folded: its breath never opens it past 0.12)');
    if (!(c.HOOD_BLEND >= 0.3 && c.HOOD_BLEND <= 0.5)) fail('HOOD_BLEND 0.3..0.5 s (folded <-> flared)');
    if (!(c.ANIM.flare.rise >= 0.3 && c.ANIM.flare.rise <= 0.5 && c.ANIM.flare.fall >= 0.3 && c.ANIM.flare.fall <= 0.5)) fail('ANIM.flare rise and fall 0.3..0.5 s');
    // labfix1: the head's skin (HEADSKIN): a plate size under the body's, a tint a number a piece, a ridge of points and three layers naming palette colours
    const HS = c.HEADSKIN;
    if (!(HS && typeof HS.ON === 'boolean' && HS.CELL >= 0.2 && HS.CELL <= 1.5)) fail('HEADSKIN: ON (bool), CELL 0.2..1.5 m');
    for (const k of ['skull', 'crown', 'brow', 'cheek', 'jaw']) if (!(HS.TINT[k] >= 0.3 && HS.TINT[k] <= 2)) fail('HEADSKIN.TINT.' + k + ' 0.3..2');
    const pt = q => Array.isArray(q) && q.length === 2 && isNum(q[0]) && isNum(q[1]) && Math.abs(q[0]) < c.HEAD.W / 2 && q[1] > -1 && q[1] < c.HEAD.L;
    if (!(HS.RIDGE.main.length >= 2 && HS.RIDGE.main.every(pt) && HS.RIDGE.side.every(l => Array.isArray(l) && l.length >= 2 && l.every(pt)))) fail('HEADSKIN.RIDGE: main and side lines are [x, z] points on the head (|x| under half its width, z within its length)');
    if (!(HS.RIDGE.layers.length >= 1 && HS.RIDGE.layers.every(l => Array.isArray(l) && l.length === 3 && l[0] > 0 && l[0] < 0.6 && c.PAL[l[1]] !== undefined && l[2] >= 0.02 && l[2] <= 0.3))) fail('HEADSKIN.RIDGE.layers: [width m (0..0.6), a PAL key, lift m (0.02..0.3)]');
    for (const k in c.PAL) if (!(Number.isInteger(c.PAL[k]) && c.PAL[k] >= 0 && c.PAL[k] <= 0xffffff)) fail('PAL.' + k + ' is a 24-bit colour');
    if (!(c.PULSE.per > 0 && c.PULSE.lo > 0 && c.PULSE.lo <= c.PULSE.hi)) fail('PULSE: per > 0, 0 < lo <= hi');
    const T = c.TEX;
    if (!(Number.isInteger(T.size) && T.size >= 64 && (T.size & (T.size - 1)) === 0 && T.circ > 0 && T.cells >= 2 && Number.isInteger(T.rows) && T.rows >= 2 && T.rows % 2 === 0 && T.belly > 0 && T.belly < 0.25 && T.bars >= 1 && T.cracks >= 0 && T.cracks <= 1)) fail('TEX: size a power of two >= 64, circ > 0, cells >= 2, rows an even integer >= 2, 0 < belly < 0.25, bars >= 1, cracks 0..1');
    for (const id in c.CONDITIONS) { const k = c.CONDITIONS[id]; if (!(typeof k.fact === 'string' && ['>=', '<=', '>', '<', '==', '!=', 'in'].includes(k.op) && (k.op !== 'in' ? k.v !== undefined : Array.isArray(k.v)))) fail('CONDITIONS.' + id + ' = { fact, op, v }'); }
    const need = ['head', 'hood_mark', 'neck', 'coils', 'tail_club'];
    for (const id of need) if (!c.PARTS[id]) fail('PARTS.' + id + ' is needed (the brief names head, hood marking, neck, body coils, tail club)');
    for (const id in c.PARTS) {
        const p = c.PARTS[id];
        if (typeof p.weak !== 'boolean' || !isNum(p.dmg) || !isNum(p.reach) || !Array.isArray(p.exposedWhen) || !Array.isArray(p.effect) || !Array.isArray(p.dmgWhen)) fail('PARTS.' + id + ': weak (bool), dmg and reach (numbers), dmgWhen / exposedWhen / effect (lists)');
        for (const e of p.exposedWhen) if (!c.CONDITIONS[e]) fail('PARTS.' + id + '.exposedWhen names an unknown condition ' + e);
        const n = p.node;
        if (!(typeof n === 'string' && ['head', 'mark', 'club'].includes(n)) && !(Array.isArray(n) && n.length === 2 && Number.isInteger(n[0]) && Number.isInteger(n[1]) && n[0] >= 0 && n[1] > n[0])) fail('PARTS.' + id + '.node: head | mark | club | [first node, last node]');
    }
    const HT = c.HIT;                                                                       // cobrahit
    if (!(HT && HT.GROW > 0 && HT.GROW <= 0.4 && HT.UP >= 0 && HT.UP <= 0.6 && HT.CAP > 0.2 && HT.CAP <= 1 && HT.JAW >= 0 && HT.JAW <= 0.4)) fail('HIT: 0 < GROW <= 0.4, 0 <= UP <= 0.6, 0.2 < CAP <= 1, 0 <= JAW <= 0.4');
    if (!(HT.HEAD && ['x', 'top', 'bot', 'front', 'back'].every(k => isNum(HT.HEAD[k]) && HT.HEAD[k] >= 0 && HT.HEAD[k] <= 1))) fail('HIT.HEAD: x, top, bot, front, back in 0..1 m');
    if (!(HT.STEP >= 0.03 && HT.STEP <= 0.3 && Number.isInteger(HT.BISECT) && HT.BISECT >= 3 && HT.BISECT <= 12 && HT.SNAP > 0 && HT.SNAP <= 4 && HT.VISIBLE > 0 && HT.VISIBLE <= 2)) fail('HIT: STEP 0.03..0.3 m, BISECT 3..12, SNAP 0..4 m, VISIBLE 0..2 m');
    const FW = c.FOLLOW;                                                                    // cobrahit
    if (!(FW && FW.V > 0.05 && FW.V <= 1 && FW.V_OUT >= FW.V && FW.V_OUT <= 2 && FW.FREE >= 0 && FW.FREE <= 20 && FW.JUMP >= 2 && FW.JUMP <= 40 && FW.NECK_FIRST >= 0.1 && FW.NECK_FIRST < 0.95 && FW.NECK_EASE > 0 && FW.NECK_FIRST + FW.NECK_EASE <= 1)) fail('FOLLOW: 0.05 < V <= 1 m a tick, V <= V_OUT <= 2, FREE 0..20 m, JUMP 2..40 m, 0.1 <= NECK_FIRST < 0.95, 0 < NECK_EASE, NECK_FIRST + NECK_EASE <= 1');
    return true;
}
check(N);

const api = { N, check };
if (typeof window !== 'undefined') window.CobraCfg = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
