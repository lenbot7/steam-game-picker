"use strict";
/* =====================================================================
   modes.js: four new visual modes (cosmic, ocean, spooky, synthwave) and
   big upgrades for the old five:
   · an animated background scene for every mode (one canvas, ~30 fps)
   · a special pick reveal per mode, and an intro when you switch modes
   · cursor effects (hearts, stardust, bubbles, neon, pixels, a lantern)
   · chaos: a chaos meter that fills as you click, pick and reroll, and
     fires one of 14 random chaos events when it's full
   · silly: squishy buttons, honks, googly eyes and very real cat ads
   · chill: a little lo-fi radio, synthesized live (no audio files)
   · retro: a high-score HUD and a CRT boot-up
   · spooky: a shy ghost that peeks in now and then
   Looks & sounds only: nothing here touches the odds.
   ===================================================================== */

Object.assign(FX_DEFAULTS, {ambient: true, cursorfx: true, reveals: true, chaosEvents: true, lofi: false});

/* ================================================================ the new modes */
Object.assign(FX_MODES, {
  cosmic:    {ic: "🌌", name: "Cosmic",    sub: "what shall we launch tonight? ✦"},
  ocean:     {ic: "🌊", name: "Ocean",     sub: "what shall we dive into? 🫧"},
  spooky:    {ic: "👻", name: "Spooky",    sub: "what shall we play… if you dare"},
  synthwave: {ic: "🌆", name: "Synthwave", sub: "what are we playing tonight? ▲"},
});
const MODE_DESC = {
  cute:      "Floating bokeh, falling petals, a heart trail and a gift-wrapped reveal.",
  chaos:     "Fill the chaos meter (top bar) to set off one of 14 random chaos events.",
  silly:     "Googly eyes, squishy buttons, surprise honks and very real cat ads.",
  chill:     "Soft rain, nothing bouncy, and an optional lo-fi radio.",
  retro:     "Pixel stars, a high-score HUD and a CRT boot-up.",
  cosmic:    "Nebulas, shooting stars, a ringed planet and warp-speed reveals.",
  ocean:     "Light rays, fish, swaying seaweed and bubbles everywhere.",
  spooky:    "Cute ghosts, bats, fog, a lantern cursor and a shy ghost to find.",
  synthwave: "A neon sunset, an endless grid and VHS-style reveals.",
};
// a short echo, for spacey sounds
const echoTone = (o, n = 3, gap = 0.12) => { for (let i = 0; i < n; i++) tone(Object.assign({}, o, {at: (o.at || 0) + i * gap, v: (o.v || 0.2) * Math.pow(0.42, i)})); };
Object.assign(SOUNDS, {
  cosmic: {
    tick:   () => tone({f: 1900 + Math.random() * 600, d: 0.03, v: 0.05}),
    win:    () => { tone({f: 98, to: 196, d: 1.4, v: 0.12, attack: 0.3}); [392, 523, 659, 784, 1047].forEach((f, i) => echoTone({f, d: 0.5, type: "triangle", v: 0.1, at: i * 0.09}, 3, 0.14)); },
    up:     () => echoTone({f: 880, to: 1320, d: 0.16, v: 0.12}),
    down:   () => echoTone({f: 660, to: 330, d: 0.2, v: 0.1}),
    pop:    () => tone({f: 1500, to: 2300, d: 0.06, v: 0.1}),
    trophy: () => [659, 880, 1109, 1319, 1760].forEach((f, i) => echoTone({f, d: 0.4, type: "triangle", v: 0.09, at: i * 0.08})),
    mode:   () => { tone({f: 200, to: 1600, d: 0.8, v: 0.12, attack: 0.25}); noise({d: 0.6, v: 0.04, hp: 4000}); },
    nope:   () => tone({f: 330, to: 110, d: 0.5, v: 0.12, vib: 5}),
  },
  ocean: {
    tick:   () => { const f = 380 + Math.random() * 320; tone({f, to: f * 2.2, d: 0.05, v: 0.08}); },
    win:    () => { noise({d: 1, v: 0.1, hp: 300}); arp([440, 554, 659, 880], {v: 0.14, step: 0.1, d: 0.4}); for (let i = 0; i < 5; i++) { const f = 500 + Math.random() * 500; tone({f, to: f * 2.4, d: 0.06, v: 0.06, at: 0.45 + i * 0.07}); } },
    up:     () => tone({f: 500, to: 1400, d: 0.12, v: 0.12}),
    down:   () => tone({f: 600, to: 250, d: 0.2, v: 0.1}),
    pop:    () => tone({f: 700, to: 1600, d: 0.05, v: 0.12}),
    trophy: () => { arp([523, 659, 784, 1047], {v: 0.14, step: 0.09, d: 0.35}); for (let i = 0; i < 6; i++) { const f = 600 + Math.random() * 600; tone({f, to: f * 2.4, d: 0.06, v: 0.05, at: 0.35 + i * 0.06}); } },
    mode:   () => { noise({d: 1.3, v: 0.12, hp: 200}); tone({f: 300, to: 600, d: 0.5, v: 0.08, attack: 0.1}); },
    nope:   () => tone({f: 250, to: 150, d: 0.35, v: 0.12, vib: 4}),
  },
  spooky: {
    tick:   () => tone({f: 170 + Math.random() * 50, d: 0.05, type: "triangle", v: 0.07}),
    win:    () => { arp([220, 262, 330, 415, 440], {type: "square", v: 0.035, d: 0.5, step: 0.11}); tone({f: 440, to: 880, d: 1.1, v: 0.09, at: 0.5, vib: 6, attack: 0.1}); },
    up:     () => tone({f: 500, to: 750, d: 0.3, v: 0.1, vib: 7}),
    down:   () => tone({f: 400, to: 200, d: 0.4, v: 0.1, vib: 5}),
    pop:    () => tone({f: 1100, to: 600, d: 0.07, type: "triangle", v: 0.1}),
    trophy: () => { arp([440, 523, 659, 831, 880], {type: "triangle", v: 0.1, d: 0.4, step: 0.1}); tone({f: 880, to: 1320, d: 0.9, v: 0.06, at: 0.5, vib: 6}); },
    mode:   () => { noise({d: 1.1, v: 0.06, hp: 600}); tone({f: 300, to: 600, d: 1.1, v: 0.09, vib: 6, attack: 0.2}); },
    nope:   () => { tone({f: 196, d: 0.25, type: "triangle", v: 0.12}); tone({f: 185, d: 0.4, type: "triangle", v: 0.12, at: 0.22}); },
  },
  synthwave: {
    tick:   () => tone({f: 1000, d: 0.025, type: "square", v: 0.04}),
    win:    () => { noise({d: 0.15, v: 0.12, hp: 1500}); [220, 277, 330, 440, 554, 659].forEach((f, i) => { tone({f, d: 0.5, type: "sawtooth", v: 0.04, at: i * 0.08}); tone({f: f * 1.006, d: 0.5, type: "sawtooth", v: 0.04, at: i * 0.08}); }); tone({f: 55, d: 0.9, type: "sawtooth", v: 0.06, at: 0.4}); },
    up:     () => tone({f: 330, to: 990, d: 0.14, type: "sawtooth", v: 0.06}),
    down:   () => tone({f: 990, to: 220, d: 0.18, type: "sawtooth", v: 0.06}),
    pop:    () => tone({f: 1320, d: 0.05, type: "square", v: 0.05}),
    trophy: () => [440, 554, 659, 880, 1109].forEach((f, i) => { tone({f, d: 0.3, type: "sawtooth", v: 0.05, at: i * 0.07}); tone({f: f * 1.007, d: 0.3, type: "sawtooth", v: 0.05, at: i * 0.07}); }),
    mode:   () => { tone({f: 110, to: 880, d: 0.5, type: "sawtooth", v: 0.07}); tone({f: 111, to: 885, d: 0.5, type: "sawtooth", v: 0.07}); },
    nope:   () => tone({f: 220, to: 110, d: 0.35, type: "sawtooth", v: 0.07}),
  },
});
Object.assign(ANNOUNCE, {
  cosmic:    ["✦ transmission received:", "the stars have aligned for:", "mission control confirms:", "a comet streaked past and spelled:", "orbit locked on:", "signal from deep space:", "tonight's constellation is:"],
  ocean:     ["something surfaced 🫧", "the tide brought in:", "a message in a bottle says:", "the octopus pointed at:", "fresh catch of the day:", "the whales are singing about:", "found at the bottom of the sea:"],
  spooky:    ["the spirits have whispered…", "a voice from the attic says:", "the candle flickered and spelled:", "the old portrait's eyes moved to:", "something in the closet wants:", "the crystal ball reveals:", "a cold breeze carried a name:"],
  synthwave: ["▲ now playing:", "tonight's feature presentation:", "rewind complete. press play on:", "the neon sign flickers:", "side A, track 1:", "cruising toward:", "the night drive ends at:"],
});
Object.assign(MODE_LABELS, {
  cosmic:    {pick: "Launch!",       pick3: "Three moons",    reroll: "Another galaxy", mystery: "🎁 Black hole",     showdown: "⚔️ Star duel",   tot: "🥊 Orbit off"},
  ocean:     {pick: "Dive in!",      pick3: "Three shells",   reroll: "Throw it back",  mystery: "🎁 Treasure chest", showdown: "⚔️ Tide battle", tot: "🥊 Splash-off"},
  spooky:    {pick: "Summon a game", pick3: "Three spirits",  reroll: "Banish it",      mystery: "🎁 Cursed box",     showdown: "⚔️ Haunt-off",   tot: "🥊 Boo or boo"},
  synthwave: {pick: "Hit play",      pick3: "Triple feature", reroll: "Rewind",         mystery: "🎁 Mixtape",        showdown: "⚔️ Face-off",    tot: "🥊 Side A / B"},
});
Object.assign(CAT_LINES.hello, {
  cosmic:    ["greetings, earthling :3", "the stars told me you'd come back ✦", "*floats in zero-g* hi!!", "{name} reporting for space duty"],
  ocean:     ["blub blub! hi! 🫧", "welcome to the deep end :3", "i found a shell for you 🐚", "the water's warm, come pick a game"],
  spooky:    ["boo! did i scare you? :3", "the candles are lit… let's pick", "*appears from the shadows* hiii", "{name} is not a ghost. probably."],
  synthwave: ["hey. the night is young ▲", "*puts on shades* let's go", "welcome back to the neon city", "the radio's playing our song"],
});
Object.assign(CAT_LINES.pick, {
  cosmic:    ["{game}: cleared for launch ✦", "mission control approves {game}", "{game}! a stellar choice", "the stars spell {game}"],
  ocean:     ["{game}! fresh from the deep 🐟", "i fished up {game}!", "{game} washed ashore just for you", "dive into {game}! 🫧"],
  spooky:    ["the spirits chose {game}…", "{game}… if you dare 👻", "{game} rose from the crypt", "a ghost whispered {game}"],
  synthwave: ["{game}. totally rad ▲", "now playing: {game}", "{game} at midnight. perfect.", "cruising into {game} 🌆"],
});
Object.assign(CAT_LINES.pet, {
  cosmic:    ["*floats happily* ✦", "purr levels: astronomical", "my heart is a supernova 💫"],
  ocean:     ["blub purr blub 🫧", "*happy fish noises*", "you're my pearl 🐚"],
  spooky:    ["purr… purrr… 👻", "*spooky happy noises*", "you're un-boo-lievably nice"],
  synthwave: ["purr in stereo ▲", "*vibes to the beat*", "so rad. so soft."],
});
HATS.push(
  {id: "planet", ic: "🪐", name: "Tiny planet", need: "Try cosmic mode",    ok: () => !!C().modes.cosmic},
  {id: "shell",  ic: "🐚", name: "Seashell",    need: "Try ocean mode",     ok: () => !!C().modes.ocean},
  {id: "bat",    ic: "🦇", name: "Bat buddy",   need: "Try spooky mode",    ok: () => !!C().modes.spooky},
  {id: "shades", ic: "🕶️", name: "Shades",      need: "Try synthwave mode", ok: () => !!C().modes.synthwave},
);
TROPHIES.push(
  {id: "cosmic",   ic: "🌌", name: "Space cadet",       desc: "Try cosmic mode",                          test: c => !!(c.modes && c.modes.cosmic)},
  {id: "oceanm",   ic: "🌊", name: "Deep diver",        desc: "Try ocean mode",                           test: c => !!(c.modes && c.modes.ocean)},
  {id: "spookym",  ic: "👻", name: "Not scared at all", desc: "Try spooky mode",                          test: c => !!(c.modes && c.modes.spooky)},
  {id: "synth",    ic: "🌆", name: "Neon nights",       desc: "Try synthwave mode",                       test: c => !!(c.modes && c.modes.synthwave)},
  {id: "tourist",  ic: "🧳", name: "Mode tourist",      desc: "Try every visual mode",                    test: c => Object.keys(FX_MODES).every(k => c.modes && c.modes[k])},
  {id: "chaos5",   ic: "🌪️", name: "Chaos gremlin",     desc: "Set off 5 chaos events",                   test: c => (c.chaosEvents || 0) >= 5},
  {id: "chaos25",  ic: "☄️", name: "Walking disaster",  desc: "Set off 25 chaos events",                  test: c => (c.chaosEvents || 0) >= 25},
  {id: "lofi10",   ic: "🎧", name: "Rainy day radio",   desc: "Listen to 10 minutes of lo-fi radio",      test: c => (c.lofiMin || 0) >= 10},
  {id: "adblock",  ic: "🛡️", name: "Ad blocker",        desc: "Close 5 cat ads in silly mode",            test: c => (c.adsClosed || 0) >= 5},
  {id: "ghostpal", ic: "🫂", name: "Ghost friend",      desc: "Find the shy ghost in spooky mode 3 times", test: c => (c.ghosts || 0) >= 3},
);

/* ================================================================ little helpers */
const MD = {mx: innerWidth / 2, my: innerHeight / 2, timers: new Set()};
const mdR = (a, b) => a + Math.random() * (b - a);
function mdHex(h) { const n = parseInt(String(h).replace("#", ""), 16) || 0; return [n >> 16, n >> 8 & 255, n & 255]; }
function mdA(h, a) { const [r, g, b] = mdHex(h); return `rgba(${r},${g},${b},${a})`; }
function mdMix(h1, h2, t) { const a = mdHex(h1), b = mdHex(h2); return "#" + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, "0")).join(""); }
function mdPal() {
  const fl = document.documentElement.dataset.flavor || "latte", P = Object.assign({}, CTP[fl] || CTP.latte);
  P.dark = fl !== "latte";
  return P;
}
function mdLater(fn, ms) { const t = setTimeout(() => { MD.timers.delete(t); fn(); }, ms); MD.timers.add(t); return t; }
const mdDialogOpen = () => !!document.querySelector("dialog[open]");
function mdOverlay(cls, html, ms) {
  const d = document.createElement("div");
  d.className = "mdov " + cls; d.setAttribute("aria-hidden", "true"); d.innerHTML = html || "";
  document.body.appendChild(d);
  setTimeout(() => d.remove(), ms);
  return d;
}

/* ================================================================ 🎨 ANIMATED BACKGROUNDS
   One fixed canvas behind everything. "full" scenes paint the whole
   background (the new modes); the others float things over the mode's
   own CSS background. Drawn at most ~30 times a second, paused when the
   window is hidden, and a single still frame under reduced motion.  */
const AMB = {cv: null, ctx: null, w: 0, h: 0, dpr: 1, cost: 0, scene: null, s: null, P: null, raf: 0, last: 0, t: 0, warp: 0};
const AMB_SPR = new Map();
const ambOn = () => fxPrefs().ambient !== false;
function ambSprite(col, kind) {
  const key = col + kind; let s = AMB_SPR.get(key); if (s) return s;
  s = document.createElement("canvas"); s.width = s.height = 64;
  const x = s.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  if (kind === "disc") { g.addColorStop(0, mdA(col, .95)); g.addColorStop(.72, mdA(col, .7)); g.addColorStop(1, mdA(col, 0)); }
  else { g.addColorStop(0, mdA(col, 1)); g.addColorStop(.3, mdA(col, .5)); g.addColorStop(1, mdA(col, 0)); }
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  if (AMB_SPR.size > 120) AMB_SPR.clear();
  AMB_SPR.set(key, s); return s;
}
const ambGlow = col => ambSprite(col, "glow");
const ambDisc = col => ambSprite(col, "disc");
function ambLayer(w, h, paint) {
  const c = document.createElement("canvas"), d = AMB.dpr;
  c.width = Math.max(1, Math.round(w * d)); c.height = Math.max(1, Math.round(h * d));
  const x = c.getContext("2d"); x.setTransform(d, 0, 0, d, 0, 0); paint(x, w, h);
  return c;
}
function mdHeartPath(x, cx, cy, r) {
  x.beginPath(); x.moveTo(cx, cy + r * .9);
  x.bezierCurveTo(cx - r * 1.6, cy - r * .2, cx - r * .6, cy - r * 1.3, cx, cy - r * .4);
  x.bezierCurveTo(cx + r * .6, cy - r * 1.3, cx + r * 1.6, cy - r * .2, cx, cy + r * .9);
  x.closePath();
}
function cuteBit(w, h, cols, anywhere) {
  return {x: mdR(0, w), y: anywhere ? mdR(0, h) : -20, vx: mdR(-8, 8), vy: mdR(14, 32), r: mdR(4, 8), rot: mdR(0, 6.3), vr: mdR(-1.2, 1.2),
          f: mdR(.4, 1), ph: mdR(0, 7), a: mdR(.25, .5), c: pickOne(cols), heart: Math.random() < .35};
}
function chillDrop(w, h, anywhere) { return {x: mdR(0, w), y: anywhere ? mdR(0, h) : mdR(-40, 0), r: mdR(1.5, 4), v: 0, wait: mdR(0, 6), a: mdR(.1, .22)}; }
function mdGhost(x, gx, gy, s, P, t, ph, dir) {
  const D = P.dark;
  x.save(); x.translate(gx, gy); x.scale(dir, 1);
  x.fillStyle = D ? P.text : P.base; x.strokeStyle = D ? P.overlay2 : P.overlay0; x.lineWidth = 1.5;
  x.beginPath(); x.arc(0, 0, s, Math.PI, 0); x.lineTo(s, s * 1.05);
  const n = 4, wv = Math.sin(t * 4 + ph) * s * .1;
  for (let i = 0; i < n; i++) {
    const x1 = s - (i + .5) * (2 * s / n), x2 = s - (i + 1) * (2 * s / n);
    x.quadraticCurveTo(x1, s * 1.05 + (i % 2 ? -1 : 1) * (s * .22 + wv), x2, s * 1.05);
  }
  x.closePath(); x.globalAlpha = .85; x.fill(); x.globalAlpha = .45; x.stroke();
  x.globalAlpha = .92; x.fillStyle = D ? P.crust : P.text;
  for (const ex of [-.32, .32]) { x.beginPath(); x.ellipse(s * ex, -s * .05, s * .11, s * .16, 0, 0, 7); x.fill(); }
  x.globalAlpha = .45; x.fillStyle = P.pink;
  for (const ex of [-.52, .52]) { x.beginPath(); x.ellipse(s * ex, s * .2, s * .13, s * .07, 0, 0, 7); x.fill(); }
  x.globalAlpha = .8; x.fillStyle = D ? P.crust : P.text;
  x.beginPath(); x.ellipse(0, s * .22, s * .07, s * .09 + Math.sin(t * 2 + ph) * s * .02, 0, 0, 7); x.fill();
  x.restore();
}
function mdBat(x, bx, by, s, flap, col) {
  const wy = flap * s * .7;
  x.fillStyle = col; x.beginPath();
  x.moveTo(bx, by - s * .1);
  x.quadraticCurveTo(bx - s * .6, by - s * .5 - wy, bx - s * 1.5, by - wy * .6);
  x.quadraticCurveTo(bx - s * 1.1, by - wy * .2 + s * .15, bx - s * .95, by + s * .3);
  x.quadraticCurveTo(bx - s * .6, by + s * .05, bx - s * .35, by + s * .35);
  x.lineTo(bx, by + s * .45); x.lineTo(bx + s * .35, by + s * .35);
  x.quadraticCurveTo(bx + s * .6, by + s * .05, bx + s * .95, by + s * .3);
  x.quadraticCurveTo(bx + s * 1.1, by - wy * .2 + s * .15, bx + s * 1.5, by - wy * .6);
  x.quadraticCurveTo(bx + s * .6, by - s * .5 - wy, bx, by - s * .1);
  x.fill();
  x.beginPath(); x.moveTo(bx - s * .2, by - s * .05); x.lineTo(bx - s * .14, by - s * .42); x.lineTo(bx - s * .02, by - s * .12);
  x.lineTo(bx + s * .02, by - s * .12); x.lineTo(bx + s * .14, by - s * .42); x.lineTo(bx + s * .2, by - s * .05); x.fill();
}
function mdTree(c, x0, y0, len, ang, depth, lw) {
  const x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len;
  c.lineWidth = lw; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  if (depth <= 0) return;
  const n = depth > 3 ? 2 : (Math.random() < .5 ? 2 : 3);
  for (let i = 0; i < n; i++) mdTree(c, x1, y1, len * mdR(.62, .8), ang + mdR(-.35, .35) + (i - (n - 1) / 2) * .55, depth - 1, Math.max(1, lw * .66));
}
function mdFish(x, f, t) {
  x.save(); x.translate(f.x, f.y + Math.sin(t * 1.6 + f.ph) * 4); x.scale(f.dir, 1);
  const s = f.s, tw = Math.sin(t * 9 + f.ph) * s * .18;
  x.fillStyle = f.c; x.beginPath(); x.ellipse(0, 0, s, s * .48, 0, 0, 7); x.fill();
  x.beginPath(); x.moveTo(-s * .8, 0); x.lineTo(-s * 1.55, -s * .5 + tw); x.lineTo(-s * 1.55, s * .5 + tw); x.closePath(); x.fill();
  x.globalAlpha *= .9; x.fillStyle = f.eye; x.beginPath(); x.arc(s * .5, -s * .1, s * .11, 0, 7); x.fill();
  x.restore();
}

const AMB_SCENES = {
  /* 🌸 bokeh and petals, over cute mode's own background */
  cute: {
    init(w, h, P) {
      const cols = [P.pink, P.mauve, P.flamingo, P.lavender, P.peach, P.sky];
      return {cols,
        dots: Array.from({length: Math.round(clamp(w * h / 60000, 10, 40))}, () => ({x: mdR(0, w), y: mdR(0, h), r: mdR(10, 48), c: pickOne(cols), v: mdR(3, 12), ph: mdR(0, 7), a: mdR(.07, .17)})),
        bits: Array.from({length: 12}, () => cuteBit(w, h, cols, true))};
    },
    draw(x, s, t, dt, w, h) {
      for (const d of s.dots) {
        d.y -= d.v * dt; d.x += Math.sin(t * .3 + d.ph) * 4 * dt;
        if (d.y < -d.r) { d.y = h + d.r; d.x = mdR(0, w); }
        x.globalAlpha = d.a * (.75 + .25 * Math.sin(t * .8 + d.ph));
        x.drawImage(ambDisc(d.c), d.x - d.r, d.y - d.r, d.r * 2, d.r * 2);
      }
      for (const b of s.bits) {
        b.y += b.vy * dt; b.x += (b.vx + Math.sin(t * b.f + b.ph) * 18) * dt; b.rot += b.vr * dt;
        if (b.y > h + 20) Object.assign(b, cuteBit(w, h, s.cols, false));
        x.globalAlpha = b.a; x.save(); x.translate(b.x, b.y); x.rotate(b.rot); x.fillStyle = b.c;
        if (b.heart) mdHeartPath(x, 0, 0, b.r); else { x.beginPath(); x.ellipse(0, 0, b.r, b.r * .55, 0, 0, 7); }
        x.fill(); x.restore();
      }
    },
  },
  /* 🌀 glitch blocks and tumbling shapes; more of them as the chaos meter fills */
  chaos: {
    init(w, h, P) {
      const cols = ACCENTS.map(a => P[a]);
      return {cols, blocks: [], tear: null,
        shapes: Array.from({length: 10}, () => ({x: mdR(0, w), y: mdR(0, h), vx: mdR(-40, 40), vy: mdR(-40, 40), r: mdR(10, 26), rot: 0, vr: mdR(-2, 2), k: Math.floor(mdR(0, 4)), c: pickOne(cols)}))};
    },
    draw(x, s, t, dt, w, h) {
      const heat = CX.v / 100;
      if (dt && Math.random() < (1.5 + heat * 12) * dt) s.blocks.push({x: mdR(-50, w), y: mdR(0, h), w: mdR(30, 240), h: mdR(2, 12), c: pickOne(s.cols), life: 0, max: mdR(.4, 1.2), dx: mdR(-70, 70)});
      for (const b of s.blocks) {
        b.life += dt; b.x += b.dx * dt;
        x.globalAlpha = (.22 + heat * .14) * Math.sin(Math.PI * Math.min(1, b.life / b.max)); x.fillStyle = b.c; x.fillRect(b.x, b.y, b.w, b.h);
      }
      s.blocks = s.blocks.filter(b => b.life < b.max);
      x.lineWidth = 2.5; x.lineJoin = "round";
      const sp = 1 + heat * 2.5;
      for (const p of s.shapes) {
        p.x += p.vx * dt * sp; p.y += p.vy * dt * sp; p.rot += p.vr * dt * sp;
        if (p.x < -40) p.x = w + 40; if (p.x > w + 40) p.x = -40; if (p.y < -40) p.y = h + 40; if (p.y > h + 40) p.y = -40;
        x.globalAlpha = .2 + heat * .2; x.strokeStyle = p.c; x.save(); x.translate(p.x, p.y); x.rotate(p.rot); x.beginPath();
        if (p.k === 0) { x.moveTo(0, -p.r); x.lineTo(p.r * .87, p.r * .5); x.lineTo(-p.r * .87, p.r * .5); x.closePath(); }
        else if (p.k === 1) x.rect(-p.r * .7, -p.r * .7, p.r * 1.4, p.r * 1.4);
        else if (p.k === 2) x.arc(0, 0, p.r * .75, 0, 7);
        else { x.moveTo(-p.r, 0); for (let i = 1; i <= 6; i++) x.lineTo(-p.r + i * p.r / 3, i % 2 ? -p.r * .45 : 0); }
        x.stroke(); x.restore();
      }
      // a slow "tear" band now and then
      if (!s.tear && dt && Math.random() < (.08 + heat * .4) * dt) s.tear = {y: mdR(0, h), life: 0, max: mdR(.6, 1.4), hh: mdR(14, 40), c: pickOne(s.cols)};
      if (s.tear) {
        const T = s.tear; T.life += dt; T.y += 60 * dt;
        x.globalAlpha = .1 * Math.sin(Math.PI * Math.min(1, T.life / T.max)); x.fillStyle = T.c; x.fillRect(0, T.y, w, T.hh);
        if (T.life > T.max) s.tear = null;
      }
    },
  },
  /* 🤪 bouncy blobs with googly eyes that watch your mouse */
  silly: {
    init(w, h, P) {
      const cols = [P.yellow, P.teal, P.peach, P.pink, P.green, P.sky, P.mauve];
      const sgn = () => Math.random() < .5 ? -1 : 1;
      return {blobs: Array.from({length: Math.round(clamp(w / 280, 4, 7))}, (_, i) => ({x: mdR(60, w - 60), y: mdR(60, h - 60), vx: mdR(30, 60) * sgn(), vy: mdR(30, 60) * sgn(),
        r: mdR(22, 40), c: cols[i % cols.length], sq: 0, ph: mdR(0, 7), eyes: [{x: 0, y: 0, vx: 0, vy: 0}, {x: 0, y: 0, vx: 0, vy: 0}]}))};
    },
    draw(x, s, t, dt, w, h, P) {
      for (const b of s.blobs) {
        b.x += b.vx * dt; b.y += b.vy * dt;
        let hit = false;
        if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); hit = true; } else if (b.x > w - b.r) { b.x = w - b.r; b.vx = -Math.abs(b.vx); hit = true; }
        if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); hit = true; } else if (b.y > h - b.r) { b.y = h - b.r; b.vy = -Math.abs(b.vy); hit = true; }
        if (hit) { b.sq = 1; for (const e of b.eyes) { e.vx += mdR(-40, 40); e.vy += mdR(-40, 40); } }
        b.sq = Math.max(0, b.sq - dt * 3);
        const r = b.r * (1 + .04 * Math.sin(t * 3 + b.ph));
        x.save(); x.translate(b.x, b.y); x.scale(1 + .16 * b.sq, 1 - .16 * b.sq);
        x.globalAlpha = .26; x.fillStyle = b.c; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill();
        const dx = MD.mx - b.x, dy = MD.my - b.y, dd = Math.hypot(dx, dy) || 1;
        b.eyes.forEach((e, i) => {
          const tx = dx / dd * r * .12, ty = dy / dd * r * .12;
          e.vx += ((tx - e.x) * 60 - e.vx * 6) * dt; e.vy += ((ty - e.y) * 60 - e.vy * 6) * dt;
          e.x += e.vx * dt; e.y += e.vy * dt;
          const m = Math.hypot(e.x, e.y), lim = r * .14; if (m > lim) { e.x *= lim / m; e.y *= lim / m; }
          const ex = (i ? .36 : -.36) * r, ey = -.15 * r;
          x.globalAlpha = .75; x.fillStyle = CTP.latte.base; x.beginPath(); x.arc(ex, ey, r * .27, 0, 7); x.fill();
          x.fillStyle = CTP.mocha.crust; x.beginPath(); x.arc(ex + e.x, ey + e.y, r * .13, 0, 7); x.fill();
        });
        x.restore();
      }
    },
  },
  /* 🍵 soft rain and drops sliding down the glass */
  chill: {
    init(w, h) {
      return {drops: Array.from({length: Math.round(clamp(w * h / 9000, 60, 220))}, () => ({x: mdR(0, w), y: mdR(0, h), l: mdR(10, 26), v: mdR(260, 420)})),
              glass: Array.from({length: 16}, () => chillDrop(w, h, true))};
    },
    draw(x, s, t, dt, w, h, P) {
      x.strokeStyle = P.dark ? P.overlay2 : P.overlay0; x.lineWidth = 1.2; x.lineCap = "round"; x.globalAlpha = P.dark ? .2 : .22;
      x.beginPath();
      for (const d of s.drops) {
        d.y += d.v * dt; d.x += d.v * .16 * dt;
        if (d.y > h + 30) { d.y = mdR(-60, -10); d.x = mdR(-h * .16, w); }
        x.moveTo(d.x, d.y); x.lineTo(d.x - d.l * .16, d.y - d.l);
      }
      x.stroke();
      for (const g of s.glass) {
        if (g.wait > 0) g.wait -= dt; else { g.v = Math.min(70, g.v + 40 * dt); g.y += g.v * dt; if (Math.random() < .6 * dt) { g.wait = mdR(.3, 2); g.v = 0; } }
        if (g.y > h + 10) Object.assign(g, chillDrop(w, h, false));
        x.globalAlpha = g.a; x.fillStyle = P.dark ? P.sky : P.sapphire; x.beginPath(); x.arc(g.x, g.y, g.r, 0, 7); x.fill();
        x.globalAlpha = g.a * 1.6; x.fillStyle = P.dark ? P.text : P.base; x.beginPath(); x.arc(g.x - g.r * .35, g.y - g.r * .35, g.r * .3, 0, 7); x.fill();
      }
    },
  },
  /* 🕹️ a chunky pixel starfield */
  retro: {
    init(w, h, P) {
      const cols = [P.text, P.sky, P.pink, P.yellow, P.green];
      return {st: Array.from({length: Math.round(clamp(w * h / 7000, 80, 300))}, () => ({x: mdR(0, w), y: mdR(0, h), z: Math.ceil(mdR(0, 3)), c: pickOne(cols)}))};
    },
    draw(x, s, t, dt, w, h) {
      const sp = 1 + AMB.warp * 6;
      for (const p of s.st) {
        p.x -= p.z * 18 * dt * sp; if (p.x < 0) { p.x = w; p.y = mdR(0, h); }
        x.globalAlpha = .12 + p.z * .08; x.fillStyle = p.c;
        const sz = p.z === 3 ? 4 : 2, len = AMB.warp > .05 ? Math.round(AMB.warp * p.z * 10) * 2 : 0;
        x.fillRect(Math.round(p.x / 2) * 2, Math.round(p.y / 2) * 2, sz + len, sz);
      }
    },
  },
  /* 🌌 nebulas, twinkling stars, shooting stars, a ringed planet; warp on reveal */
  cosmic: {
    full: true,
    init(w, h, P) {
      const D = P.dark;
      const top = D ? P.crust : mdMix(P.base, P.lavender, .2), bot = D ? mdMix(P.base, P.mauve, .14) : mdMix(P.base, P.pink, .18);
      const sky = ambLayer(w + 60, h + 40, c => {
        const g = c.createLinearGradient(0, 0, 0, h + 40); g.addColorStop(0, top); g.addColorStop(1, bot); c.fillStyle = g; c.fillRect(0, 0, w + 60, h + 40);
        const blobs = [[P.mauve, .22], [P.blue, .18], [P.pink, .14], [P.sapphire, .12], [P.lavender, .16]];
        for (let i = 0; i < 10; i++) {
          const [col, a] = blobs[i % blobs.length], r = mdR(.16, .38) * Math.max(w, h);
          c.globalAlpha = a * (D ? 1.5 : 1.5); c.drawImage(ambGlow(col), mdR(-.1, 1.1) * w - r, mdR(-.1, 1.1) * h - r, r * 2, r * 2);
        }
      });
      const R = clamp(Math.min(w, h) * .085, 38, 86);
      const planet = ambLayer(R * 5, R * 3, c => {
        const cx = R * 2.5, cy = R * 1.5, ring = (front) => {
          c.save(); c.translate(cx, cy); c.rotate(-.32); c.beginPath();
          c.ellipse(0, 0, R * 2.1, R * .5, 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2);
          c.strokeStyle = mdA(P.yellow, D ? .55 : .75); c.lineWidth = R * .16; c.stroke();
          c.strokeStyle = mdA(P.peach, D ? .4 : .6); c.lineWidth = R * .06; c.stroke(); c.restore();
        };
        ring(false);
        const g = c.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
        g.addColorStop(0, D ? P.peach : mdMix(P.peach, P.base, .2)); g.addColorStop(1, D ? mdMix(P.maroon, P.crust, .35) : P.maroon);
        c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fill();
        c.save(); c.clip(); c.globalAlpha = .18; c.fillStyle = P.rosewater;
        for (let i = 0; i < 4; i++) c.fillRect(cx - R, cy - R * .7 + i * R * .42, R * 2, R * .14);
        c.restore();
        ring(true);
      });
      const cols = D ? [P.text, P.text, P.lavender, P.sky, P.yellow, P.pink] : [P.mauve, P.blue, P.lavender, P.pink, P.overlay2];
      const stars = Array.from({length: Math.round(clamp(w * h / 4200, 120, 520))}, () => ({x: mdR(0, w), y: mdR(0, h), z: Math.ceil(mdR(0, 3)), c: pickOne(cols), ph: mdR(0, 7), f: mdR(.6, 2.2)}));
      return {sky, planet, R, stars, shoot: [], next: mdR(1.5, 4), px: w - R * 5 - 30, py: h - R * 3 - 20};
    },
    draw(x, s, t, dt, w, h, P) {
      x.globalAlpha = 1; x.drawImage(s.sky, -30 + Math.sin(t * .05) * 26, -20 + Math.cos(t * .04) * 18, w + 60, h + 40);
      const cx = w / 2, cy = h * .42, warp = AMB.warp;
      x.lineCap = "round";
      for (const p of s.stars) {
        p.x -= p.z * 2.4 * dt; if (p.x < -4) p.x = w + 4;
        if (warp > .02) {
          const dx = p.x - cx, dy = p.y - cy;
          p.x += dx * warp * p.z * .9 * dt; p.y += dy * warp * p.z * .9 * dt;
          if (p.x < -10 || p.x > w + 10 || p.y < -10 || p.y > h + 10) { p.x = cx + mdR(-.15, .15) * w; p.y = cy + mdR(-.15, .15) * h; }
          x.globalAlpha = .5 + p.z * .15; x.strokeStyle = p.c; x.lineWidth = p.z * .7;
          x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - dx * warp * .06 * p.z, p.y - dy * warp * .06 * p.z); x.stroke();
        } else {
          x.globalAlpha = (.3 + p.z * .17) * (.55 + .45 * Math.sin(t * p.f + p.ph)); x.fillStyle = p.c;
          const z = p.z === 3 ? 2.2 : p.z === 2 ? 1.5 : 1; x.fillRect(p.x, p.y, z, z);
        }
      }
      x.globalAlpha = 1; x.drawImage(s.planet, s.px, s.py + Math.sin(t * .4) * 6, s.R * 5, s.R * 3);
      s.next -= dt;
      if (s.next <= 0 && dt) { s.next = mdR(2.5, 7); s.shoot.push({x: mdR(.2, 1) * w, y: mdR(0, .45) * h, vx: -mdR(500, 800), vy: mdR(180, 320), life: 0, max: mdR(.5, .9)}); }
      for (const m of s.shoot) {
        m.life += dt; m.x += m.vx * dt; m.y += m.vy * dt;
        const k = Math.sin(Math.PI * Math.min(1, m.life / m.max)), g = x.createLinearGradient(m.x, m.y, m.x - m.vx * .18, m.y - m.vy * .18);
        g.addColorStop(0, mdA(P.dark ? P.text : P.mauve, .9 * k)); g.addColorStop(1, mdA(P.dark ? P.lavender : P.pink, 0));
        x.globalAlpha = 1; x.strokeStyle = g; x.lineWidth = 2; x.beginPath(); x.moveTo(m.x, m.y); x.lineTo(m.x - m.vx * .18, m.y - m.vy * .18); x.stroke();
      }
      s.shoot = s.shoot.filter(m => m.life < m.max);
    },
  },
  /* 🌊 light rays, caustics, fish, seaweed and bubbles */
  ocean: {
    full: true,
    init(w, h, P) {
      const D = P.dark;
      const top = D ? mdMix(P.base, P.sapphire, .3) : mdMix(P.base, P.sky, .3), mid = D ? mdMix(P.base, P.blue, .14) : mdMix(P.base, P.sapphire, .2), bot = D ? P.crust : mdMix(P.base, P.blue, .28);
      const bg = ambLayer(w, h, c => {
        const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, top); g.addColorStop(.45, mid); g.addColorStop(1, bot);
        c.fillStyle = g; c.fillRect(0, 0, w, h);
        c.fillStyle = mdMix(bot, P.yellow, D ? .1 : .22); c.beginPath(); c.moveTo(0, h);
        for (let i = 0; i <= 6; i++) c.quadraticCurveTo(w * (i + .5) / 6, h - mdR(20, 46), w * (i + 1) / 6, h - mdR(8, 22));
        c.lineTo(w, h); c.closePath(); c.fill();
      });
      const fishCols = [P.peach, P.yellow, P.pink, P.teal, P.flamingo, P.green];
      return {bg,
        rays: Array.from({length: 6}, () => ({x: mdR(0, w), wid: mdR(40, 140), sk: mdR(-.25, .25), ph: mdR(0, 7), sp: mdR(.1, .3)})),
        bubs: Array.from({length: 34}, () => ({x: mdR(0, w), y: mdR(0, h), r: mdR(2, 7), v: mdR(18, 50), ph: mdR(0, 7)})),
        fish: Array.from({length: Math.round(clamp(w / 220, 5, 9))}, () => { const dir = Math.random() < .5 ? -1 : 1; return {x: mdR(0, w), y: mdR(.15, .85) * h, dir, v: mdR(18, 50), s: mdR(7, 15), ph: mdR(0, 7), c: pickOne(fishCols), eye: D ? P.crust : P.text}; }),
        weeds: Array.from({length: Math.round(w / 70)}, () => ({x: mdR(0, w), hh: mdR(.07, .2) * h, c: Math.random() < .6 ? P.green : P.teal, ph: mdR(0, 7), lw: mdR(4, 9)}))};
    },
    kick(s, w, h) { for (let i = 0; i < 26; i++) s.bubs.push({x: w / 2 + mdR(-.3, .3) * w, y: h + mdR(0, 80), r: mdR(2, 8), v: mdR(80, 160), ph: mdR(0, 7), tmp: 1}); },
    draw(x, s, t, dt, w, h, P) {
      const D = P.dark;
      x.globalAlpha = 1; x.drawImage(s.bg, 0, 0, w, h);
      const rc = D ? P.sky : P.base;
      for (const r of s.rays) {
        const sk = r.sk + Math.sin(t * r.sp + r.ph) * .08, g = x.createLinearGradient(0, 0, 0, h * .9);
        g.addColorStop(0, mdA(rc, D ? .09 : .4)); g.addColorStop(1, mdA(rc, 0));
        x.fillStyle = g; x.beginPath(); x.moveTo(r.x - r.wid / 2, 0); x.lineTo(r.x + r.wid / 2, 0);
        x.lineTo(r.x + sk * h + r.wid * 1.5, h * .9); x.lineTo(r.x + sk * h - r.wid * 1.5, h * .9); x.closePath(); x.fill();
      }
      x.strokeStyle = D ? P.sky : P.base; x.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        x.globalAlpha = D ? .07 : .35; x.beginPath();
        for (let X = 0; X <= w; X += 16) { const Y = 26 + i * 20 + Math.sin(X / 70 + t * (1 + i * .3) + i) * 5; X ? x.lineTo(X, Y) : x.moveTo(X, Y); }
        x.stroke();
      }
      x.lineCap = "round";
      for (const wd of s.weeds) {
        const sw = Math.sin(t * .9 + wd.ph) * wd.hh * .22;
        x.globalAlpha = D ? .42 : .5; x.strokeStyle = wd.c; x.lineWidth = wd.lw;
        x.beginPath(); x.moveTo(wd.x, h + 4); x.quadraticCurveTo(wd.x - sw * .6, h - wd.hh * .5, wd.x + sw, h - wd.hh); x.stroke();
      }
      for (const f of s.fish) {
        f.x += f.v * f.dir * dt;
        if (f.x < -40 || f.x > w + 40) { f.dir = Math.random() < .5 ? -1 : 1; f.x = f.dir > 0 ? -30 : w + 30; f.y = mdR(.15, .85) * h; }
        x.globalAlpha = D ? .5 : .6; mdFish(x, f, t);
      }
      const sp = 1 + AMB.warp * 2;
      x.lineWidth = 1.2;
      for (const b of s.bubs) {
        b.y -= b.v * dt * sp; const bx = b.x + Math.sin(t * 2 + b.ph) * 4;
        if (b.y < -10) { if (b.tmp) { b.dead = 1; continue; } b.y = h + 10; b.x = mdR(0, w); }
        x.globalAlpha = .45; x.strokeStyle = D ? P.sky : P.sapphire; x.beginPath(); x.arc(bx, b.y, b.r, 0, 7); x.stroke();
        x.globalAlpha = .55; x.fillStyle = D ? P.text : P.base; x.beginPath(); x.arc(bx - b.r * .35, b.y - b.r * .35, b.r * .28, 0, 7); x.fill();
      }
      if (s.bubs.some(b => b.dead)) s.bubs = s.bubs.filter(b => !b.dead);
    },
  },
  /* 👻 moon, a bare tree, fog, cute ghosts, bats and fireflies */
  spooky: {
    full: true,
    init(w, h, P) {
      const D = P.dark;
      const top = D ? mdMix(P.crust, P.mauve, .08) : mdMix(P.base, P.mauve, .14), bot = D ? mdMix(P.base, P.mauve, .3) : mdMix(P.base, P.lavender, .22);
      const hill1 = D ? mdMix(P.crust, P.mauve, .22) : mdMix(P.base, P.lavender, .4), hill2 = D ? P.crust : mdMix(P.base, P.mauve, .32);
      const bg = ambLayer(w, h, c => {
        const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, top); g.addColorStop(1, bot); c.fillStyle = g; c.fillRect(0, 0, w, h);
        const mr = clamp(Math.min(w, h) * .07, 34, 80), mx = w * .84, my = h * .2;
        c.globalAlpha = D ? .45 : .45; c.drawImage(ambGlow(P.yellow), mx - mr * 4, my - mr * 4, mr * 8, mr * 8);
        c.globalAlpha = D ? .95 : .9; c.fillStyle = D ? mdMix(P.yellow, P.rosewater, .5) : mdMix(P.yellow, P.base, .6); c.beginPath(); c.arc(mx, my, mr, 0, 7); c.fill();
        c.globalAlpha = .12; c.fillStyle = P.overlay2;
        for (const [ox, oy, rr] of [[-.3, -.2, .18], [.25, .1, .24], [-.05, .38, .12]]) { c.beginPath(); c.arc(mx + ox * mr, my + oy * mr, rr * mr, 0, 7); c.fill(); }
        c.globalAlpha = 1; c.fillStyle = hill1; c.beginPath(); c.moveTo(0, h);
        c.lineTo(0, h * .8); c.quadraticCurveTo(w * .25, h * .7, w * .5, h * .8); c.quadraticCurveTo(w * .78, h * .9, w, h * .76); c.lineTo(w, h); c.fill();
        c.fillStyle = hill2; c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * .88); c.quadraticCurveTo(w * .3, h * .8, w * .62, h * .9); c.quadraticCurveTo(w * .85, h * .96, w, h * .9); c.lineTo(w, h); c.fill();
        c.strokeStyle = hill2; c.lineCap = "round"; mdTree(c, w * .1, h * .78, h * .11, -Math.PI / 2 + .05, 6, 9);
        for (let i = 0; i < 5; i++) {
          const tx = w * (.3 + i * .14) + mdR(-20, 20), ty = h * .9 + mdR(-6, 10) - (i === 2 ? h * .02 : 0), tw = mdR(14, 22), th = tw * mdR(1.1, 1.5);
          c.fillStyle = hill2; c.beginPath(); c.moveTo(tx - tw / 2, ty); c.lineTo(tx - tw / 2, ty - th + tw / 2); c.arc(tx, ty - th + tw / 2, tw / 2, Math.PI, 0); c.lineTo(tx + tw / 2, ty); c.fill();
        }
        const vg = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .3, w / 2, h / 2, Math.hypot(w, h) * .6);
        vg.addColorStop(0, mdA(D ? P.crust : P.mauve, 0)); vg.addColorStop(1, mdA(D ? P.crust : P.mauve, D ? .55 : .16));
        c.fillStyle = vg; c.fillRect(0, 0, w, h);
      });
      return {bg, bats: [], nextBat: mdR(2, 5),
        fog: Array.from({length: 5}, () => ({x: mdR(0, w), y: mdR(.64, .98) * h, r: mdR(.14, .26) * w, v: mdR(6, 16) * (Math.random() < .5 ? -1 : 1), a: mdR(.05, .1)})),
        ghosts: Array.from({length: 3}, (_, i) => ({x: mdR(0, w), y: mdR(.25, .7) * h, v: mdR(14, 26) * (i % 2 ? -1 : 1), s: mdR(18, 30), ph: mdR(0, 7), boost: 0})),
        flies: Array.from({length: 18}, () => ({x: mdR(0, w), y: mdR(.45, 1) * h, vx: mdR(-12, 12), vy: mdR(-12, 12), ph: mdR(0, 7), f: mdR(.35, .7)}))};
    },
    kick(s) { for (const g of s.ghosts) g.boost = 1; s.nextBat = 0; },
    draw(x, s, t, dt, w, h, P) {
      const D = P.dark;
      x.globalAlpha = 1; x.drawImage(s.bg, 0, 0, w, h);
      const fogC = D ? P.overlay2 : P.base;
      for (const f of s.fog) {
        f.x += f.v * dt; if (f.x < -f.r) f.x = w + f.r; if (f.x > w + f.r) f.x = -f.r;
        x.globalAlpha = f.a * (D ? 1.6 : 2.6); x.drawImage(ambGlow(fogC), f.x - f.r, f.y - f.r * .5, f.r * 2, f.r);
      }
      for (const g of s.ghosts) {
        g.boost = Math.max(0, g.boost - dt * .6);
        g.x += g.v * (1 + g.boost * 10) * dt; if (g.x < -60) g.x = w + 60; if (g.x > w + 60) g.x = -60;
        mdGhost(x, g.x, g.y + Math.sin(t * 1.3 + g.ph) * 12, g.s, P, t, g.ph, g.v > 0 ? 1 : -1);
      }
      s.nextBat -= dt;
      if (s.nextBat <= 0 && dt) { s.nextBat = mdR(4, 9); const dir = Math.random() < .5 ? 1 : -1, n = Math.random() < .4 ? 3 : 1; for (let i = 0; i < n; i++) s.bats.push({x: dir > 0 ? -30 - i * 40 : w + 30 + i * 40, y: mdR(.08, .5) * h + i * 18, v: mdR(110, 170) * dir, ph: mdR(0, 7), s: mdR(8, 14)}); }
      for (const b of s.bats) { b.x += b.v * dt; x.globalAlpha = D ? .75 : .6; mdBat(x, b.x, b.y + Math.sin(t * 3 + b.ph) * 10, b.s, Math.sin(t * 16 + b.ph), D ? P.crust : P.overlay2); }
      s.bats = s.bats.filter(b => b.x > -80 && b.x < w + 80);
      for (const f of s.flies) {
        f.vx += mdR(-20, 20) * dt; f.vy += mdR(-20, 20) * dt; f.vx = clamp(f.vx, -16, 16); f.vy = clamp(f.vy, -16, 16);
        f.x += f.vx * dt; f.y += f.vy * dt; if (f.x < 0 || f.x > w) f.vx *= -1; if (f.y < h * .35 || f.y > h) f.vy *= -1;
        const a = .5 + .5 * Math.sin(t * f.f * 6.28 + f.ph);
        x.globalAlpha = a * .5; x.drawImage(ambGlow(D ? P.yellow : P.peach), f.x - 9, f.y - 9, 18, 18);
        x.globalAlpha = a * .9; x.fillStyle = D ? P.yellow : P.peach; x.fillRect(f.x - 1, f.y - 1, 2, 2);
      }
    },
  },
  /* 🌆 striped sun, neon mountains and an endless grid */
  synthwave: {
    full: true,
    init(w, h, P) {
      const D = P.dark, hy = Math.round(h * .6), R = clamp(Math.min(w, h) * .2, 90, 230);
      const sky = ambLayer(w, h, c => {
        const g = c.createLinearGradient(0, 0, 0, hy);
        g.addColorStop(0, D ? P.crust : mdMix(P.base, P.lavender, .3));
        g.addColorStop(.55, D ? mdMix(P.crust, P.mauve, .3) : mdMix(P.base, P.mauve, .24));
        g.addColorStop(1, D ? mdMix(P.base, P.pink, .42) : mdMix(P.base, P.peach, .45));
        c.fillStyle = g; c.fillRect(0, 0, w, hy);
        c.globalAlpha = D ? .5 : .55; c.drawImage(ambGlow(P.pink), w / 2 - R * 2.2, hy - R * 2.4, R * 4.4, R * 4.4);
        c.globalAlpha = 1;
        const gg = c.createLinearGradient(0, hy, 0, h);
        gg.addColorStop(0, D ? mdMix(P.crust, P.mauve, .24) : mdMix(P.base, P.mauve, .2)); gg.addColorStop(1, D ? P.crust : mdMix(P.base, P.lavender, .32));
        c.fillStyle = gg; c.fillRect(0, hy, w, h - hy);
        const lc = D ? P.pink : P.mauve, vg = c.createLinearGradient(0, hy, 0, h);
        vg.addColorStop(0, mdA(lc, 0)); vg.addColorStop(.25, mdA(lc, .55)); vg.addColorStop(1, mdA(lc, .95));
        c.strokeStyle = vg;
        for (const [lw, a] of [[5, .18], [1.6, 1]]) {
          c.lineWidth = lw; c.globalAlpha = a; c.beginPath();
          for (let i = -16; i <= 16; i++) { c.moveTo(w / 2 + i * w * .004, hy); c.lineTo(w / 2 + i * w * .11, h); }
          c.stroke();
        }
        c.globalAlpha = 1;
      });
      const my = Math.round(hy - h * .2);
      const mtn = ambLayer(w, hy - my, c => { c.translate(0, -my);
        const range = (base, amp, fill, line, n) => {
          const pts = [[0, hy]]; for (let i = 0; i <= n; i++) pts.push([w * i / n, hy - base - mdR(0, amp) * (i % 2 ? 1 : .35)]); pts.push([w, hy]);
          c.fillStyle = fill; c.beginPath(); pts.forEach(([X, Y], i) => i ? c.lineTo(X, Y) : c.moveTo(X, Y)); c.fill();
          c.strokeStyle = mdA(line, .7); c.lineWidth = 1.6; c.beginPath(); pts.slice(1, -1).forEach(([X, Y], i) => i ? c.lineTo(X, Y) : c.moveTo(X, Y)); c.stroke();
        };
        range(h * .03, h * .13, D ? mdMix(P.crust, P.mauve, .28) : mdMix(P.base, P.mauve, .32), P.pink, 14);
        range(0, h * .06, D ? mdMix(P.crust, P.mauve, .12) : mdMix(P.base, P.lavender, .5), P.sky, 22);
      });
      const sunCv = document.createElement("canvas"); sunCv.width = sunCv.height = Math.ceil(R * 2 * AMB.dpr);
      const lineG = (() => { const g = AMB.ctx.createLinearGradient(0, hy, 0, h); const lc = D ? P.pink : P.mauve; g.addColorStop(0, mdA(lc, 0)); g.addColorStop(.25, mdA(lc, .55)); g.addColorStop(1, mdA(lc, .95)); return g; })();
      const cols = D ? [P.text, P.lavender, P.pink] : [P.mauve, P.lavender, P.pink];
      return {hy, my, R, sky, mtn, sunCv, lineG, scroll: 0,
        stars: Array.from({length: Math.round(clamp(w * hy / 6000, 40, 160))}, () => ({x: mdR(0, w), y: mdR(0, hy * .7), c: pickOne(cols), ph: mdR(0, 7), f: mdR(.5, 2)}))};
    },
    draw(x, s, t, dt, w, h, P) {
      const {hy, R} = s, D = P.dark;
      x.globalAlpha = 1; x.drawImage(s.sky, 0, 0, w, h);
      for (const p of s.stars) { x.globalAlpha = (.35 + .4 * Math.sin(t * p.f + p.ph)) * (1 - p.y / hy); x.fillStyle = p.c; x.fillRect(p.x, p.y, 1.6, 1.6); }
      // the sun, with stripes sliding down
      const sc = s.sunCv.getContext("2d"), d = AMB.dpr;
      sc.setTransform(d, 0, 0, d, 0, 0); sc.globalCompositeOperation = "source-over"; sc.clearRect(0, 0, R * 2, R * 2);
      const g = sc.createLinearGradient(0, 0, 0, R * 2); g.addColorStop(0, P.yellow); g.addColorStop(.5, P.peach); g.addColorStop(1, P.pink);
      sc.fillStyle = g; sc.beginPath(); sc.arc(R, R, R, 0, 7); sc.fill();
      sc.globalCompositeOperation = "destination-out";
      const gap = R * .12, ph = (t * R * .05) % gap;
      for (let y = R * .42 + ph - gap; y < R * 1.4; y += gap) { if (y < R * .4) continue; const k = (y - R * .42) / (R * .98); sc.fillRect(0, y, R * 2, 1.5 + k * R * .07); }
      sc.fillRect(0, R * 1.32, R * 2, R);   // nothing below the horizon
      x.globalAlpha = 1; x.drawImage(s.sunCv, w / 2 - R, hy - R * 1.32, R * 2, R * 2);
      x.drawImage(s.mtn, 0, s.my, w, hy - s.my);
      // the grid
      const sp = 1 + AMB.warp * 5;
      s.scroll = (s.scroll + dt * .6 * sp) % 1;
      x.strokeStyle = s.lineG;
      for (const [lw, a] of [[5, .18], [1.6, 1]]) {
        x.lineWidth = lw; x.globalAlpha = a; x.beginPath();
        for (let k = 0; k < 26; k++) { const z = k + 1 - s.scroll, f = 1 / (1 + z * .55), y = hy + (h - hy) * f; x.moveTo(0, y); x.lineTo(w, y); }
        x.stroke();
      }
      x.globalAlpha = D ? .6 : .5; x.fillStyle = D ? P.pink : P.mauve; x.fillRect(0, hy - 1, w, 2);
    },
  },
};
function ambMount() {
  if (AMB.cv) return;
  const cv = document.createElement("canvas");
  cv.id = "ambient"; cv.setAttribute("aria-hidden", "true");
  document.body.prepend(cv);
  AMB.cv = cv; AMB.ctx = cv.getContext("2d");
  ambSize();
}
function ambSize() {
  if (!AMB.cv) return;
  AMB.dpr = Math.min(1.25, devicePixelRatio || 1);   // soft backgrounds don't need full retina resolution
  AMB.w = innerWidth; AMB.h = innerHeight;
  AMB.cv.width = Math.round(AMB.w * AMB.dpr); AMB.cv.height = Math.round(AMB.h * AMB.dpr);
  AMB.ctx.setTransform(AMB.dpr, 0, 0, AMB.dpr, 0, 0);
  ambScene();
}
function ambScene() {
  const sc = ambOn() ? AMB_SCENES[fxMode()] || null : null;
  document.documentElement.classList.toggle("amb-full", !!(sc && sc.full));
  if (!AMB.cv) return;
  ambRun(false);
  AMB.P = mdPal(); AMB.scene = sc; AMB.t = 0; AMB.warp = 0;
  AMB.cv.hidden = !sc;
  AMB.s = sc ? sc.init(AMB.w, AMB.h, AMB.P) : null;
  if (!sc) return;
  ambDraw(0);
  ambRun(true);
}
function ambDraw(dt) {
  const {ctx, scene, w, h} = AMB; if (!ctx || !scene) return;
  AMB.warp = Math.max(0, AMB.warp - dt * .9);
  if (!scene.full) ctx.clearRect(0, 0, w, h);
  ctx.save();
  try { scene.draw(ctx, AMB.s, AMB.t, dt, w, h, AMB.P); } catch (e) { console.warn("ambient", e); ambRun(false); }
  ctx.restore();
}
function ambLoop(now) {
  AMB.raf = requestAnimationFrame(ambLoop);
  if (now - AMB.last < (AMB.cost > 7 ? 48 : 31)) return;   // ~30 fps, or ~20 on a slow machine
  const dt = AMB.last ? Math.min(.1, (now - AMB.last) / 1000) : .033;
  AMB.last = now; AMB.t += dt;
  const t0 = performance.now();
  ambDraw(dt);
  AMB.cost = AMB.cost * .9 + (performance.now() - t0) * .1;
}
function ambRun(go) {
  if (go && !AMB.raf && AMB.scene && !document.hidden && !reducedMotion()) { AMB.last = 0; AMB.raf = requestAnimationFrame(ambLoop); }
  if (!go && AMB.raf) { cancelAnimationFrame(AMB.raf); AMB.raf = 0; }
}
function ambKick(n = 1.3) {
  if (!AMB.scene || reducedMotion()) return;
  AMB.warp = Math.max(AMB.warp, n);
  if (AMB.scene.kick) AMB.scene.kick(AMB.s, AMB.w, AMB.h);
}
// keep the scene's colors in step with the theme
const _applyThemeMD = applyTheme;
applyTheme = function (t) { _applyThemeMD(t); if (AMB.cv) ambScene(); };

/* ================================================================ ✨ PICK REVEALS (one per mode) */
const revealOk = () => fxPrefs().reveals !== false && !reducedMotion();
const REVEALS = {
  cute(card, box) {   // gift wrap that opens
    box.insertAdjacentHTML("beforeend", `<div class="rv-gift" aria-hidden="true"><i class="rv-gl"></i><i class="rv-gr"></i><b>🎀</b></div>`);
    mdLater(() => box.querySelector(".rv-gift")?.remove(), 1500);
  },
  chaos(card) {
    card.classList.add("rv-glitch");
    mdOverlay("rv-edge", "", 900);
    mdLater(() => card.classList.remove("rv-glitch"), 900);
  },
  silly(card) {   // the letters drop in one by one
    const h = card.querySelector(".rbody h2"); if (!h || h.children.length) return;
    const txt = h.textContent, n = txt.replace(/\s/g, "").length || 1; let i = 0;
    h.style.setProperty("--st", Math.min(45, 1100 / n) + "ms");
    h.setAttribute("aria-label", txt);
    h.innerHTML = txt.split(/(\s+)/).map(w => /^\s*$/.test(w) ? w : `<span class="rv-w">${[...w].map(ch => `<span class="rv-l" style="--i:${i++};--r:${Math.round(mdR(-50, 50))}deg">${esc(ch)}</span>`).join("")}</span>`).join("");
    mdLater(() => { if (h.isConnected && h.querySelector(".rv-l")) { h.textContent = txt; h.removeAttribute("aria-label"); h.style.removeProperty("--st"); } }, 1100 + 1300);
  },
  chill(card) {
    card.classList.add("calm-ok", "rv-calm");
    mdLater(() => card.classList.remove("calm-ok", "rv-calm"), 1500);
  },
  retro(card, box) {
    box.insertAdjacentHTML("beforeend", `<div class="rv-retro" aria-hidden="true"><span>PLAYER 1 READY</span></div>`);
    mdLater(() => box.querySelector(".rv-retro")?.remove(), 1500);
  },
  cosmic(card, box) {
    card.classList.add("rv-warp");
    box.insertAdjacentHTML("beforeend", `<div class="rv-flare" aria-hidden="true"></div>`);
    mdLater(() => { card.classList.remove("rv-warp"); box.querySelector(".rv-flare")?.remove(); }, 1300);
  },
  ocean(card, box) {
    card.classList.add("rv-rise");
    box.insertAdjacentHTML("beforeend", `<div class="rv-ripple" aria-hidden="true"><i></i><i></i><i></i></div>`);
    const r = box.getBoundingClientRect();
    for (let i = 0; i < 16; i++) {
      const s = particle("", r.left + r.width * mdR(.1, .9), r.bottom - mdR(0, 30), "rv-bub", {"--dx": mdR(-40, 40) + "px", "--dy": -mdR(140, 320) + "px"});
      const z = mdR(6, 16); s.style.width = s.style.height = z + "px"; s.style.animationDelay = mdR(0, .4) + "s";
    }
    mdLater(() => { card.classList.remove("rv-rise"); box.querySelector(".rv-ripple")?.remove(); }, 1500);
  },
  spooky(card, box) {
    card.classList.add("rv-haunt");
    box.insertAdjacentHTML("beforeend", `<div class="rv-dim" aria-hidden="true"></div><div class="rv-ghost" aria-hidden="true">👻</div>`);
    mdLater(() => { card.classList.remove("rv-haunt"); box.querySelectorAll(".rv-dim,.rv-ghost").forEach(e => e.remove()); }, 1800);
  },
  synthwave(card, box) {
    card.classList.add("rv-scan");
    box.insertAdjacentHTML("beforeend", `<div class="rv-line" aria-hidden="true"></div>`);
    mdLater(() => { card.classList.remove("rv-scan"); box.querySelector(".rv-line")?.remove(); }, 1400);
  },
};
on("picked", () => {
  if (ambOn()) ambKick();
  if (!revealOk()) return;
  const box = $("#result"), card = box && box.querySelector(".rcard"); if (!card) return;
  const fn = REVEALS[fxMode()]; if (fn) fn(card, box);
});

/* ================================================================ 🎬 MODE INTROS (when you switch modes) */
const MODE_INTRO = {
  retro() {
    const n = (LIB && (LIB.length ?? LIB.size)) || 0;
    mdOverlay("mi-crt", `<div class="crt-in"><p style="--d:.25s">CAT-OS BIOS v6.1</p><p style="--d:.5s">MEMORY CHECK ... 9 LIVES OK</p><p style="--d:.75s">SCANNING LIBRARY ... ${n} GAMES</p><p style="--d:1s" class="crt-go">▶ PRESS START</p></div>`, 1900);
  },
  cosmic() { mdOverlay("mi-warp", "<i></i>", 1300); ambKick(1.8); },
  ocean() { mdOverlay("mi-wave", `<svg viewBox="0 0 1200 200" preserveAspectRatio="none"><path d="M0 60 Q150 0 300 60 T600 60 T900 60 T1200 60 V200 H0Z"/></svg><div></div>`, 1400); ambKick(1); },
  spooky() { mdOverlay("mi-boo", "<span>👻</span>", 1500); },
  synthwave() { mdOverlay("mi-vhs", `<span class="vhs-play">▶ PLAY</span><i></i>`, 1500); ambKick(1.4); },
  chaos() { if (cxOn()) cxBanner("⚠️ SYSTEM UNSTABLE ⚠️", "fill the chaos meter up top and see what happens"); },
};
const _setFxModeMD = setFxMode;
setFxMode = function (m, announce) {
  const prev = fxMode();
  _setFxModeMD(m, announce);
  if (announce && fxMode() !== prev && fxPrefs().reveals !== false && !reducedMotion()) { const f = MODE_INTRO[fxMode()]; if (f) f(); }
};

/* ================================================================ 🖱️ CURSOR EFFECTS */
const CURSOR_FX = {
  cute:      {gap: 80,  make: (x, y) => { const s = particle(pickOne(["♡", "💗", "✿", "♡"]), x, y, "cfx cfx-heart", {"--dx": mdR(-14, 14) + "px"}); s.style.color = `var(--ctp-${pickOne(["pink", "mauve", "flamingo", "red"])})`; }},
  cosmic:    {gap: 28,  make: (x, y) => { const s = particle("", x + mdR(-4, 4), y + mdR(-4, 4), "cfx cfx-dust", {"--dx": mdR(-10, 10) + "px", "--dy": mdR(6, 24) + "px"}); s.style.background = `var(--ctp-${pickOne(["lavender", "sky", "yellow", "pink", "text"])})`; }},
  ocean:     {gap: 90,  make: (x, y) => { const s = particle("", x, y, "cfx cfx-bub", {"--dx": mdR(-12, 12) + "px"}); const z = mdR(6, 13); s.style.width = s.style.height = z + "px"; }},
  synthwave: {gap: 24,  make: (x, y) => { const s = particle("", x, y, "cfx cfx-neon", {}); s.style.setProperty("--c", `var(--ctp-${pickOne(["pink", "sky", "mauve"])})`); }},
  retro:     {gap: 45,  make: (x, y) => { const s = particle("", Math.round(x / 6) * 6, Math.round(y / 6) * 6, "cfx cfx-px", {}); s.style.background = `var(--ctp-${pickOne(["green", "pink", "sky", "yellow"])})`; }},
  silly:     {gap: 210, make: (x, y, a) => { const s = particle("🐾", x, y, "cfx cfx-paw", {}); s.style.rotate = (a * 180 / Math.PI + 90) + "deg"; }},
};
let mdCurT = 0, mdLastX = 0, mdLastY = 0;
document.addEventListener("mousemove", e => {
  MD.mx = e.clientX; MD.my = e.clientY;
  const m = fxMode();
  if (m === "spooky") lanternMove();
  if (m === "silly") gglyQueue();
  const cf = CURSOR_FX[m]; if (!cf || fxPrefs().cursorfx === false || reducedMotion()) return;
  const now = performance.now(); if (now - mdCurT < cf.gap) return;
  const a = Math.atan2(e.clientY - mdLastY, e.clientX - mdLastX), moved = Math.hypot(e.clientX - mdLastX, e.clientY - mdLastY);
  mdLastX = e.clientX; mdLastY = e.clientY;
  if (moved < 6) return;
  mdCurT = now;
  cf.make(e.clientX, e.clientY, a);
}, {passive: true});

/* 🏮 spooky: a soft lantern light that follows the mouse */
function lanternSync() {
  const el = $("#lantern"); if (!el) return;
  el.hidden = !(fxMode() === "spooky" && fxPrefs().cursorfx !== false);
  if (!el.hidden) lanternMove();
}
let lanternRAF = 0;
function lanternMove() {
  if (lanternRAF) return;
  lanternRAF = requestAnimationFrame(() => {
    lanternRAF = 0; const el = $("#lantern"); if (!el || el.hidden) return;
    el.style.setProperty("--lx", MD.mx + "px"); el.style.setProperty("--ly", MD.my + "px");
  });
}

/* ================================================================ 🌀 CHAOS METER + CHAOS EVENTS */
const CX = {v: 0, last: 0, cool: 0, busy: null, nextGlitch: 0, nextScramble: 0, recent: [], endT: 0};
const cxOn = () => fxMode() === "chaos" && fxPrefs().chaosEvents !== false && !reducedMotion();
function cxRender() {
  const el = $("#chaosMeter"); if (!el) return;
  el.hidden = !cxOn();
  const bar = el.querySelector("i"); if (bar) bar.style.width = CX.v.toFixed(1) + "%";
  el.classList.toggle("hot", CX.v >= 75 && !CX.busy);
  el.classList.toggle("boom", !!CX.busy);
  el.classList.toggle("cool", Date.now() < CX.cool && !CX.busy);
  el.title = CX.busy ? `Chaos event: ${CX.busy.name}!` : Date.now() < CX.cool ? "Chaos meter: cooling down…" : `Chaos meter: ${Math.round(CX.v)}%. Fill it up for a chaos event!`;
}
function cxAdd(n) {
  if (!cxOn() || CX.busy) return;
  const now = Date.now(); if (now < CX.cool) return;
  CX.v = Math.min(100, CX.v + n); CX.last = now; cxRender();
  if (CX.v >= 100) cxFire();
}
function cxBanner(title, sub) {
  $$(".cx-banner").forEach(b => b.remove());
  const b = document.createElement("div");
  b.className = "cx-banner"; b.setAttribute("role", "status");
  b.innerHTML = `<b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ""}`;
  document.body.appendChild(b);
  setTimeout(() => b.remove(), 2300);
}
// pick on-screen elements for the events that move things around
function cxEls(sel, max = 40) {
  const H = innerHeight, W = innerWidth;
  return $$(sel).filter(e => { const r = e.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < H && r.right > 0 && r.left < W; }).slice(0, max);
}
const CX_MOVERS = ".top > *, aside .fgroup, .stage, .grid .card, .listbar";
const CX_EVENTS = [
  {id: "gravity", ic: "🪂", name: "Gravity failure", sub: "everything falls down. it'll get back up.", d: 3800,
    run() { const H = innerHeight; for (const e of cxEls(CX_MOVERS, 36)) { const r = e.getBoundingClientRect(); e.style.setProperty("--cxy", Math.max(0, H - r.bottom - 4) + "px"); e.style.setProperty("--cxr", mdR(-24, 24) + "deg"); e.style.setProperty("--cxd", mdR(0, .35) + "s"); e.classList.add("cx-fall"); }
            snd(() => { tone({f: 900, to: 120, d: 1, type: "triangle", v: .12}); noise({d: .4, v: .2, hp: 60, at: .9}); }); },
    end() { $$(".cx-fall").forEach(e => { e.classList.remove("cx-fall"); ["--cxy", "--cxr", "--cxd"].forEach(p => e.style.removeProperty(p)); }); }},
  {id: "spin", ic: "🌀", name: "Spin cycle", sub: "wheeeeee", d: 1900, cls: "cx-spin",
    run() { snd(() => tone({f: 200, to: 1200, d: 1.6, type: "sawtooth", v: .06, vib: 8})); }},
  {id: "rgb", ic: "🌈", name: "RGB split", sub: "your eyes are fine. probably.", d: 4200, cls: "cx-rgb",
    run() { snd(() => noise({d: .5, v: .12, hp: 3000})); }},
  {id: "cats", ic: "🐈", name: "Cat invasion", sub: "they have come for the snacks", d: 4400,
    run() {
      const n = 14;
      for (let i = 0; i < n; i++) {
        const c = document.createElement("div"), dir = Math.random() < .5 ? 1 : -1, z = mdR(34, 72);
        c.className = "cxcat" + (dir < 0 ? " l" : ""); c.setAttribute("aria-hidden", "true");
        c.innerHTML = `<svg class="cat" viewBox="0 0 64 64"><use href="#${pickOne(["cat", "cat", "cat-silly"])}"/></svg>`;
        c.style.cssText = `top:${mdR(8, 88)}vh;width:${z}px;height:${z}px;animation-duration:${mdR(2.4, 3.8)}s;animation-delay:${mdR(0, 1)}s`;
        document.body.appendChild(c); setTimeout(() => c.remove(), 5200);
      }
      for (let i = 0; i < 5; i++) setTimeout(() => snd(meow), 300 + i * 600);
    }},
  {id: "quake", ic: "🫨", name: "Earthquake", sub: "hold on to your games", d: 2600, cls: "cx-quake",
    run() { snd(() => { noise({d: 2.4, v: .22, hp: 40}); tone({f: 48, d: 2.4, type: "sawtooth", v: .08}); }); }},
  {id: "mirror", ic: "🪞", name: "Mirror world", sub: "everything is backwards. good luck.", d: 6000, cls: "cx-mirror",
    run() { snd(() => tone({f: 1200, to: 300, d: .6, v: .1, vib: 4})); }},
  {id: "zerog", ic: "🧑‍🚀", name: "Zero gravity", sub: "things are floating away…", d: 6500,
    run() { for (const e of cxEls(CX_MOVERS + ", .chip, .stage .btn", 70)) { e.style.setProperty("--fx", mdR(-40, 40) + "px"); e.style.setProperty("--fy", mdR(-50, 30) + "px"); e.style.setProperty("--fr", mdR(-14, 14) + "deg"); e.style.setProperty("--fd", mdR(2.2, 3.6) + "s"); e.classList.add("cx-float"); }
            snd(() => tone({f: 300, to: 600, d: 2, v: .08, vib: 3, attack: .4})); },
    end() { $$(".cx-float").forEach(e => { e.classList.remove("cx-float"); ["--fx", "--fy", "--fr", "--fd"].forEach(p => e.style.removeProperty(p)); }); }},
  {id: "bighead", ic: "🗿", name: "Giant titles", sub: "all titles are now very important", d: 6000, cls: "cx-bighead",
    run() { snd(() => tone({f: 120, to: 60, d: .5, type: "square", v: .08})); }},
  {id: "storm", ic: "🎨", name: "Color storm", sub: "the paint bucket tipped over", d: 5200,
    run() {
      let i = Math.floor(Math.random() * ACCENTS.length); const root = document.documentElement, pal = CTP[root.dataset.flavor] || CTP.latte;
      CX.storm = setInterval(() => { i = (i + 3) % ACCENTS.length; root.style.setProperty("--pink", pal[ACCENTS[i]]); root.style.setProperty("--lav", pal[ACCENTS[(i + 5) % ACCENTS.length]]); }, 600);
      snd(() => arp([523, 659, 784, 988, 1175], {type: "triangle", v: .08, step: .09}));
    },
    end() { clearInterval(CX.storm); applyTheme(THEME); }},
  {id: "confetti", ic: "🎊", name: "Confetti cannon", sub: "FIRE!!!", d: 2800,
    run() { [0, 700, 1400].forEach(t => setTimeout(() => { if (fxMode() === "chaos") { confetti(110); snd(() => noise({d: .25, v: .2, hp: 400})); } }, t)); }},
  {id: "upside", ic: "🙃", name: "Upside down", sub: "which way is up again?", d: 5000, cls: "cx-upside",
    run() { snd(() => tone({f: 600, to: 200, d: .8, type: "triangle", v: .1})); }},
  {id: "shuffle", ic: "🔀", name: "Shuffle", sub: "who moved my games?", d: 6000,
    run() { for (const e of $$(".grid > .card, .chips > *")) e.style.order = Math.floor(mdR(-50, 50)); snd(() => { for (let i = 0; i < 6; i++) tone({f: mdR(300, 900), d: .05, type: "square", v: .05, at: i * .06}); }); },
    end() { for (const e of $$(".grid > .card, .chips > *")) e.style.removeProperty("order"); }},
  {id: "tiny", ic: "🔬", name: "Tiny mode", sub: "where did the app go?", d: 5000, cls: "cx-tiny",
    run() { snd(() => tone({f: 400, to: 1600, d: .5, v: .08})); }},
  {id: "jelly", ic: "🍮", name: "Jelly mode", sub: "everything is wobbly now", d: 5000, cls: "cx-jelly",
    run() { snd(() => tone({f: 200, to: 400, d: .8, v: .1, vib: 12})); }},
];
function cxFire(forceId) {
  if (CX.busy) return;
  const pool = CX_EVENTS.filter(e => !CX.recent.includes(e.id));
  const ev = (forceId && CX_EVENTS.find(e => e.id === forceId)) || pickOne(pool.length ? pool : CX_EVENTS);
  CX.recent.push(ev.id); if (CX.recent.length > 5) CX.recent.shift();
  CX.busy = ev; CX.v = 100; cxRender();
  cxBanner(`${ev.ic} ${ev.name.toUpperCase()} ${ev.ic}`, ev.sub);
  snd(() => { tone({f: 880, d: .12, type: "square", v: .08}); tone({f: 660, d: .12, type: "square", v: .08, at: .14}); tone({f: 880, d: .12, type: "square", v: .08, at: .28}); });
  cnt("chaosEvents", 1); savePrefs(); checkTrophies();
  CX.t1 = setTimeout(() => {
    if (CX.busy !== ev) return;
    if (ev.cls) document.documentElement.classList.add(ev.cls);
    try { ev.run(); } catch (e) { console.warn("chaos event", e); }
    CX.t2 = setTimeout(cxEnd, ev.d);
  }, 650);
}
function cxEnd() {
  const ev = CX.busy; if (!ev) return;
  clearTimeout(CX.t1); clearTimeout(CX.t2);
  if (ev.cls) document.documentElement.classList.remove(ev.cls);
  try { ev.end && ev.end(); } catch (e) { console.warn("chaos event end", e); }
  CX.busy = null; CX.v = 0; CX.cool = Date.now() + 15000; cxRender();
}
// glitchy headings and a scrambled subtitle, now and then
function cxGlitchText() {
  const els = cxEls(".fhead, .rbody h2, .cn, .brand > div, .listbar, .sublabel", 80); if (!els.length) return;
  const e = pickOne(els); e.classList.remove("cx-gl"); void e.offsetWidth; e.classList.add("cx-gl");
  setTimeout(() => e.classList.remove("cx-gl"), 520);
}
function cxScramble() {
  const el = $(".brand small"); if (!el || el.dataset.scr) return;
  const txt = el.textContent, glyphs = "!@#$%&*?/<>{}[]=+~^ABCDEFGHJKLMNPQRSTUVWXYZ0123456789";
  el.dataset.scr = 1; let k = 0;
  const iv = setInterval(() => {
    k++;
    const done = Math.floor(txt.length * Math.max(0, k - 6) / 14);
    el.textContent = [...txt].map((c, i) => i < done || c === " " ? c : glyphs[Math.floor(Math.random() * glyphs.length)]).join("");
    if (k >= 20 || fxMode() !== "chaos") { clearInterval(iv); el.textContent = FX_MODES[fxMode()].sub; delete el.dataset.scr; }
  }, 45);
}
on("picked", () => cxAdd(16));
on("reroll", () => cxAdd(22));
on("vote", () => cxAdd(7));
document.addEventListener("click", e => { if (e.target.closest("button, .card, .chip, a, label")) cxAdd(2.5); else cxAdd(1); }, true);
document.addEventListener("keydown", () => cxAdd(1), true);

/* ================================================================ 🤪 SILLY: squish, honk, googly eyes, cat ads */
document.addEventListener("pointerdown", e => {
  if (fxMode() !== "silly" || reducedMotion()) return;
  const b = e.target.closest(".btn, .icon-btn, .chip, .seg button"); if (!b) return;
  b.classList.remove("sq"); void b.offsetWidth; b.classList.add("sq");
  setTimeout(() => b.classList.remove("sq"), 460);
  if (Math.random() < 1 / 9) {
    snd(() => { tone({f: 420, to: 380, d: .22, type: "sawtooth", v: .09}); tone({f: 212, to: 190, d: .22, type: "square", v: .05}); noise({d: .08, v: .05, hp: 2500}); });
    particle(pickOne(["HONK!", "honk", "HONK HONK", "*honk*"]), e.clientX, e.clientY - 10, "cfx cfx-honk", {"--dx": mdR(-30, 30) + "px", "--rot": mdR(-20, 20) + "deg"});
  }
}, true);

const GGLY_BTNS = ["#pickBtn", "#pick3Btn", "#mysteryBtn"];
function gglySync() {
  const want = fxMode() === "silly";
  for (const sel of GGLY_BTNS) {
    const b = $(sel); if (!b) continue;
    const has = b.querySelector(".ggly");
    if (want && !has) { b.classList.add("has-ggly"); b.insertAdjacentHTML("beforeend", `<span class="ggly" aria-hidden="true"><i></i><i></i></span>`); }
    if (!want && has) { has.remove(); b.classList.remove("has-ggly"); }
  }
  if (want) gglyQueue();
}
let gglyRAF = 0;
function gglyQueue() {
  if (gglyRAF) return;
  gglyRAF = requestAnimationFrame(() => {
    gglyRAF = 0;
    for (const e of $$(".ggly i")) {
      const r = e.getBoundingClientRect(), dx = MD.mx - (r.left + r.width / 2), dy = MD.my - (r.top + r.height / 2), d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 80) * 3;
      e.style.setProperty("--gx", (dx / d * k).toFixed(2) + "px"); e.style.setProperty("--gy", (dy / d * k).toFixed(2) + "px");
    }
  });
}

const CAT_ADS = [
  {ic: "📦", t: "BOX. It is a box.",                 p: "Sit in it. Limited time only. Cats love it, scientists baffled.",          go: "Get in the box"},
  {ic: "🧶", t: "Yarn Plus+",                         p: "Now 40% more tangly. Ask your human if yarn is right for you.",           go: "Unravel now"},
  {ic: "🔴", t: "Lasers near you",                    p: "…are looking to be chased. You'll never catch them. That's the fun.",     go: "Chase one"},
  {ic: "💤", t: "Nap insurance",                      p: "Because naps can't wait. Covers sunbeams, laps and keyboards.",           go: "Get covered"},
  {ic: "🥒", t: "Is this a cucumber?",                p: "Take our 2-question quiz. Question 1: AAAAAA. Question 2: is it gone?",   go: "Take the quiz"},
  {ic: "🐦", t: "Bird TV",                            p: "Birds, 24/7. Window not included. Chattering at the screen encouraged.",   go: "Start watching"},
  {ic: "🐟", t: "Fish? In this economy?",             p: "Cats hate this one weird trick: getting a treat for doing nothing.",       go: "Learn the trick"},
  {ic: "🛋️", t: "Couch scratched up?",                p: "Our lawyers can help. (We are cats. We scratched the couch.)",            go: "Call a lawyer"},
  {ic: "🧹", t: "Knock things off tables",            p: "Online course. 12 lessons. Lesson 1: look at your human. Then push.",      go: "Enroll"},
  {ic: "☀️", t: "Sunbeam timeshare",                  p: "Own 2:00 to 2:40 pm, every day, on the living room floor.",                go: "Claim my spot"},
];
const AD_BUY = ["you bought: one (1) imaginary box 📦", "order placed! it'll arrive never 🐾", "thank you for your purchase of: vibes", "the cat has charged your account 3 headpats", "shipping now: a single sock 🧦"];
const AD = {el: null, next: 0};
function adShow() {
  if (AD.el || mdDialogOpen() || document.hidden) return;
  const a = pickOne(CAT_ADS), el = document.createElement("div");
  el.className = "catad"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "A totally real ad");
  el.innerHTML = `<div class="catad-top"><span>📢 SPONSORED (by a cat)</span><button class="catad-x" title="Close the ad" aria-label="Close the ad">✕</button></div>
    <div class="catad-body"><div class="catad-ic">${a.ic}</div><div><b>${esc(a.t)}</b><p>${esc(a.p)}</p></div></div>
    <button class="btn small primary catad-go">${esc(a.go)}</button>`;
  document.body.appendChild(el); AD.el = el;
  snd(() => arp([784, 988, 1319], {type: "square", v: .05, step: .07, d: .1}));
  const x = el.querySelector(".catad-x");
  x.addEventListener("pointerenter", () => { if (!el.dataset.ran && Math.random() < .4) { el.dataset.ran = 1; el.classList.toggle("flip"); snd(() => tone({f: 900, to: 1500, d: .08, v: .08})); } });
  x.onclick = () => adClose(false);
  el.querySelector(".catad-go").onclick = () => adClose(true);
}
function adClose(bought) {
  const el = AD.el; if (!el) return;
  AD.el = null; AD.next = Date.now() + mdR(180, 360) * 1000;
  el.classList.add("out"); setTimeout(() => el.remove(), 400);
  if (bought) { toast(pickOne(AD_BUY)); snd(() => sfx("pop")); }
  else snd(() => tone({f: 600, to: 300, d: .12, type: "triangle", v: .08}));
  cnt("adsClosed", 1); savePrefs(); checkTrophies();
}

/* ================================================================ 👻 SPOOKY: the shy ghost */
const GHOST = {el: null, next: 0};
function ghostPeek() {
  if (GHOST.el || mdDialogOpen() || document.hidden) return;
  const side = Math.random() < .5 ? "l" : "r", el = document.createElement("button");
  el.className = "ghostpeek " + side; el.type = "button"; el.title = "Is that… a ghost?"; el.setAttribute("aria-label", "A shy ghost. Click it!");
  el.style.top = mdR(22, 68) + "vh"; el.textContent = "👻";
  document.body.appendChild(el); GHOST.el = el;
  const gone = setTimeout(() => ghostAway(false), 7500);
  el.onclick = () => {
    clearTimeout(gone);
    const r = el.getBoundingClientRect();
    particle(pickOne(["boo! 💜", "eep! you found me", "hehe hi 👋", "*shy ghost noises*"]), r.left + r.width / 2 - 30, r.top - 6, "cfx cfx-boo", {});
    snd(() => { tone({f: 500, to: 900, d: .5, v: .1, vib: 6}); tone({f: 750, to: 1300, d: .5, v: .06, vib: 6, at: .1}); });
    cnt("ghosts", 1); savePrefs(); checkTrophies();
    const n = C().ghosts;
    mdLater(() => say(n === 1 ? "oh! that's my friend. they're shy 👻" : n === 3 ? "the ghost likes you now :3 🫂" : pickOne(["boo to you too 👻", "the ghost says hi", "spooky friend found ✦"]), 2600), 500);
    ghostAway(true);
  };
}
function ghostAway(found) {
  const el = GHOST.el; if (!el) return;
  GHOST.el = null; GHOST.next = Date.now() + mdR(120, 240) * 1000;
  el.classList.add(found ? "found" : "out"); setTimeout(() => el.remove(), 600);
}

/* ================================================================ 🕹️ RETRO: high-score HUD */
const retroScore = () => { const c = C(); return (c.picks || 0) * 100 + trophyCount() * 1000 + (c.played || 0) * 500 + (c.ducks || 0) * 50; };
let hudShown = -1;
function hudRender(animate) {
  const el = $("#retroHud"); if (!el) return;
  el.hidden = fxMode() !== "retro";
  if (el.hidden) return;
  const c = C(), sc = retroScore();
  if (sc > (c.retroHi || 0)) c.retroHi = sc;
  const pad = n => String(Math.min(999999, n)).padStart(6, "0");
  el.querySelector(".rh-hi").textContent = pad(c.retroHi || 0);
  const out = el.querySelector(".rh-sc");
  if (!animate || hudShown < 0 || reducedMotion()) { out.textContent = pad(sc); hudShown = sc; return; }
  const from = hudShown, t0 = performance.now(); hudShown = sc;
  const step = now => { const k = Math.min(1, (now - t0) / 700); out.textContent = pad(Math.round(from + (sc - from) * k)); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
on("picked", () => { if (fxMode() === "retro") setTimeout(() => hudRender(true), 50); });
on("played", () => hudRender(true));

/* ================================================================ 🎧 CHILL: lo-fi radio
   A tiny live-synthesized lo-fi loop: jazzy 7th/9th chords on a soft
   electric piano, a round bass, dusty drums with swing, a sparse
   pentatonic melody, vinyl crackle and rain. No audio files.        */
const LF = {on: false, ctx: null, bus: null, lp: null, lfo: null, loops: [], timer: 0, next: 0, step: 0, bar: 0, prog: null, mel: 0, sec: 0, name: "", nb: null};
const LF_PROGS = [
  {scale: [60, 62, 64, 67, 69, 72, 74, 76], ch: [[38, [53, 57, 60, 64]], [43, [53, 57, 59, 64]], [36, [52, 55, 59, 62]], [45, [55, 59, 60, 64]]]},
  {scale: [60, 62, 64, 67, 69, 72, 74, 76], ch: [[41, [57, 60, 64, 67]], [40, [55, 59, 62, 64]], [38, [53, 57, 60, 64]], [36, [55, 59, 62, 64]]]},
  {scale: [58, 60, 62, 65, 67, 70, 72, 74], ch: [[39, [55, 58, 62, 65]], [38, [53, 57, 60, 65]], [36, [51, 55, 58, 62]], [41, [51, 55, 58, 60]]]},
  {scale: [60, 62, 64, 67, 69, 72, 74, 76], ch: [[45, [55, 60, 64, 67]], [38, [54, 57, 60, 64]], [43, [54, 59, 62, 66]], [36, [52, 55, 59, 64]]]},
];
const LF_WORDS = [["rainy", "sleepy", "cozy", "late-night", "foggy", "warm", "slow", "sunday", "quiet", "soft"], ["window", "tea", "pixels", "paws", "save file", "lamp", "blanket", "loading screen", "cat nap", "backlog", "controller", "cocoa"]];
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const lfVol = () => fxPrefs().sound ? .5 * fxPrefs().volume / 100 : 0;
const lfWant = () => fxMode() === "chill" && fxPrefs().lofi && fxPrefs().sound && !document.hidden;
function lfNoiseBuf(c, secs, fill) {
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * secs), c.sampleRate), d = b.getChannelData(0);
  fill(d, c.sampleRate); return b;
}
function lfLoop(buf, chain) {
  const src = LF.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  let node = src; for (const n of chain) { node.connect(n); node = n; }
  node.connect(LF.bus); src.start(); LF.loops.push(src);
}
function lfStart() {
  if (LF.on) return;
  const c = audio(); if (!c) return;
  LF.on = true; LF.ctx = c;
  LF.bus = c.createGain(); LF.bus.gain.value = 0.0001;
  LF.lp = c.createBiquadFilter(); LF.lp.type = "lowpass"; LF.lp.frequency.value = 2600; LF.lp.Q.value = .4;
  LF.bus.connect(LF.lp).connect(c.destination);
  LF.lfo = c.createOscillator(); const lg = c.createGain(); LF.lfo.frequency.value = .07; lg.gain.value = 500;
  LF.lfo.connect(lg).connect(LF.lp.frequency); LF.lfo.start();
  LF.nb = lfNoiseBuf(c, 1, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
  // vinyl crackle: faint hiss plus sparse pops
  const crackle = lfNoiseBuf(c, 3, (d, sr) => { for (let i = 0; i < d.length; i++) { d[i] = (Math.random() * 2 - 1) * .01; if (Math.random() < .0005) { const a = mdR(.2, .6) * (Math.random() < .5 ? -1 : 1); for (let j = 0; j < 30 && i + j < d.length; j++) d[i + j] += a * Math.exp(-j / 5); } } });
  const cg = c.createGain(); cg.gain.value = .5; lfLoop(crackle, [cg]);
  // rain on the window
  const rhp = c.createBiquadFilter(), rlp = c.createBiquadFilter(), rg = c.createGain();
  rhp.type = "highpass"; rhp.frequency.value = 400; rlp.type = "lowpass"; rlp.frequency.value = 1400; rg.gain.value = .05;
  lfLoop(lfNoiseBuf(c, 2.3, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }), [rhp, rlp, rg]);
  LF.step = 0; LF.bar = 0; LF.next = c.currentTime + .15; lfNewProg();
  LF.bus.gain.setTargetAtTime(lfVol(), c.currentTime, .8);
  LF.timer = setInterval(lfTick, 50);
  lofiPill();
}
function lfStop() {
  if (!LF.on) return;
  LF.on = false; clearInterval(LF.timer);
  const c = LF.ctx, bus = LF.bus, loops = LF.loops, lfo = LF.lfo;
  LF.loops = [];
  try { bus.gain.cancelScheduledValues(c.currentTime); bus.gain.setTargetAtTime(0.0001, c.currentTime, .15); } catch {}
  setTimeout(() => { try { loops.forEach(s => s.stop()); lfo.stop(); bus.disconnect(); } catch {} }, 700);
  lofiPill();
}
function lfSync() { if (lfWant()) lfStart(); else lfStop(); lofiPill(); }
function lfNewProg() {
  LF.prog = pickOne(LF_PROGS.filter(p => p !== LF.prog));
  LF.name = `${pickOne(LF_WORDS[0])} ${pickOne(LF_WORDS[1])}`;
  LF.mel = Math.floor(LF.prog.scale.length / 2);
  lofiPill();
}
function lfTick() {
  const c = LF.ctx; if (!c || !LF.on) return;
  LF.bus.gain.setTargetAtTime(Math.max(.0001, lfVol()), c.currentTime, .3);
  const spb = 60 / 74 / 2;
  if (LF.next < c.currentTime - 1) LF.next = c.currentTime + .05;   // woke up after a stall: don't play catch-up
  while (LF.next < c.currentTime + .25) {
    lfStepAt(LF.step, LF.next + (LF.step % 2 ? spb * .17 : 0));
    LF.next += spb; LF.step = (LF.step + 1) % 8;
    if (LF.step === 0) { LF.bar++; if (LF.bar % 8 === 0) lfNewProg(); }
  }
}
function lfOsc(f, t, d, v, type = "sine", det = 0, atk = .012) {
  const c = LF.ctx, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = f; o.detune.value = det;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + atk); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(LF.bus); o.start(t); o.stop(t + d + .05);
}
function lfHit(t, d, v, type, freq, q = .8) {
  const c = LF.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = LF.nb; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(f).connect(g).connect(LF.bus); s.start(t, Math.random() * .5); s.stop(t + d + .02);
}
function lfStepAt(s, t) {
  const [root, voicing] = LF.prog.ch[LF.bar % 4], drums = LF.bar % 8 !== 0 || s >= 4;   // a little break at the top of each loop
  if (s === 0 || (s === 3 && Math.random() < .35)) for (const n of voicing) { const st = t + Math.random() * .025; lfOsc(mtof(n), st, 1.9, .045, "triangle", mdR(-7, 7)); lfOsc(mtof(n) * 2, st, .7, .01); }
  if (s === 0 || s === 5 || (s === 3 && Math.random() < .25)) lfOsc(mtof(root), t, s === 0 ? .7 : .45, .2, "sine", 0, .02);
  if (drums) {
    if (s === 0 || s === 5 || (s === 3 && Math.random() < .2)) { const c = LF.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(115, t); o.frequency.exponentialRampToValueAtTime(42, t + .2); g.gain.setValueAtTime(.55, t); g.gain.exponentialRampToValueAtTime(0.0001, t + .32); o.connect(g).connect(LF.bus); o.start(t); o.stop(t + .35); }
    if (s === 2 || s === 6) { lfHit(t, .2, .16, "bandpass", 1800); lfOsc(185, t, .1, .05, "triangle"); }
    lfHit(t, .035, s % 2 ? .025 : .045, "highpass", 7000, .5);
  }
  if (s !== 0 && Math.random() < .2) {
    LF.mel = clamp(LF.mel + pickOne([-2, -1, -1, 1, 1, 2, 0]), 0, LF.prog.scale.length - 1);
    lfOsc(mtof(LF.prog.scale[LF.mel] + 12), t, .6, .035, "triangle", 0, .03);
  }
}
function lofiPill() {
  const el = $("#lofiPill"); if (!el) return;
  el.hidden = fxMode() !== "chill";
  el.classList.toggle("on", LF.on);
  const blocked = fxPrefs().lofi && !fxPrefs().sound;
  el.querySelector(".lp-t").textContent = LF.on ? `now playing: ${LF.name}` : blocked ? "lo-fi radio (sounds are off)" : "lo-fi radio";
  el.querySelector(".lp-b").textContent = LF.on ? "⏸" : "▶";
  el.title = LF.on ? "Pause the lo-fi radio" : "Play some lo-fi (made live, no files)";
}

/* ================================================================ 🎉 CELEBRATIONS for the new modes */
const MD_CELEB = {
  cosmic:    (el, big) => { burst(el, ["✦", "⭐", "✧", "🌟", "💫"], big ? 24 : 12); if (big) ambKick(1); },
  ocean:     (el, big) => burst(el, ["🫧", "🐚", "💧", "🐠", "🫧"], big ? 22 : 12),
  spooky:    (el, big) => burst(el, ["👻", "🦇", "🕯️", "✦", "🍬"], big ? 20 : 10),
  synthwave: (el, big) => burst(el, ["▲", "◆", "✦", "🌴", "📼"], big ? 22 : 12),
};
const _celebrateMD = celebrate;
celebrate = function (el, big) {
  const f = MD_CELEB[fxMode()];
  if (!f) return _celebrateMD(el, big);
  if (reducedMotion() || !el) return;
  f(el, big);
};

/* ================================================================ ⚙️ SETTINGS + switching */
const _renderFxUIMD = renderFxUI;
renderFxUI = function () {
  _renderFxUIMD();
  const f = fxPrefs(), set = (id, v) => { const e = $(id); if (e) e.checked = v; };
  set("#sAmbient", f.ambient !== false); set("#sCursorFx", f.cursorfx !== false); set("#sReveals", f.reveals !== false);
  set("#sChaosEv", f.chaosEvents !== false); set("#sLofi", !!f.lofi);
  const d = $("#mdDesc"); if (d) d.innerHTML = `<b>${FX_MODES[f.mode].ic} ${esc(FX_MODES[f.mode].name)}:</b> ${esc(MODE_DESC[f.mode] || "")}`;
};
function mdApply() {
  ambScene(); gglySync(); lanternSync(); hudRender(false);
  if (CX.busy && !cxOn()) cxEnd();
  if (!cxOn()) CX.v = 0;
  cxRender(); lfSync();
  if (fxMode() !== "silly" && AD.el) { AD.el.remove(); AD.el = null; }
  if (fxMode() !== "spooky" && GHOST.el) { GHOST.el.remove(); GHOST.el = null; }
  const now = Date.now();
  if (fxMode() === "silly" && AD.next < now) AD.next = now + mdR(60, 150) * 1000;
  if (fxMode() === "spooky" && GHOST.next < now) GHOST.next = now + mdR(40, 90) * 1000;
  CX.nextGlitch = now + mdR(4, 9) * 1000; CX.nextScramble = now + mdR(8, 16) * 1000;
}
on("fxMode", mdApply);
// one slow heartbeat for the timed bits
function mdTick() {
  const now = Date.now(), m = fxMode();
  if (m === "chaos") {
    if (!CX.busy && CX.v > 0 && now - CX.last > 3500) { CX.v = Math.max(0, CX.v - 4); cxRender(); }
    if (CX.cool && now > CX.cool && !CX.busy) { CX.cool = 0; cxRender(); }
    if (!reducedMotion() && !document.hidden) {
      if (now > CX.nextGlitch) { CX.nextGlitch = now + mdR(5, 12) * 1000; cxGlitchText(); }
      if (now > CX.nextScramble) { CX.nextScramble = now + mdR(15, 30) * 1000; cxScramble(); }
    }
  }
  if (m === "silly" && AD.next && now > AD.next && !AD.el) { AD.next = now + 60000; adShow(); }
  if (m === "spooky" && GHOST.next && now > GHOST.next && !GHOST.el && !reducedMotion()) { GHOST.next = now + 60000; ghostPeek(); }
  if (LF.on && !document.hidden) { LF.sec++; if (LF.sec >= 60) { LF.sec = 0; cnt("lofiMin", 1); savePrefs(); checkTrophies(); } }
}
on("cleared", what => { if (what === "trophies" || what === "everything") { CX.v = 0; hudShown = -1; hudRender(false); cxRender(); } });

on("init", () => {
  // header: chaos meter + retro HUD, next to the source switch
  const spacer = $(".top .spacer");
  if (spacer) spacer.insertAdjacentHTML("beforebegin",
    `<div id="chaosMeter" class="cxm" hidden><span class="cxm-ic">🌀</span><span class="cxm-bar"><i></i></span><span class="cxm-lbl">CHAOS</span></div>
     <div id="retroHud" class="rhud" hidden><span>1UP</span><b class="rh-sc">000000</b><span>HI</span><b class="rh-hi">000000</b><span class="rh-cr">CREDIT 99</span></div>`);
  document.body.insertAdjacentHTML("beforeend",
    `<div id="lantern" hidden aria-hidden="true"></div>
     <button id="lofiPill" class="lofipill calm-ok" type="button" hidden><span class="lp-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="lp-t">lo-fi radio</span><span class="lp-b" aria-hidden="true">▶</span></button>`);
  // settings: toggles under the visual-mode buttons
  const seg = $("#sFx");
  if (seg) seg.insertAdjacentHTML("afterend", `<div class="mddesc" id="mdDesc"></div>
    <div class="mdopts">
      <label class="toggle"><input type="checkbox" id="sAmbient"><span class="sw"></span>Animated backgrounds</label>
      <label class="toggle"><input type="checkbox" id="sCursorFx"><span class="sw"></span>Cursor effects</label>
      <label class="toggle"><input type="checkbox" id="sReveals"><span class="sw"></span>Fancy pick reveals &amp; mode intros</label>
      <label class="toggle"><input type="checkbox" id="sChaosEv"><span class="sw"></span>Chaos meter &amp; chaos events</label>
      <label class="toggle"><input type="checkbox" id="sLofi"><span class="sw"></span>Lo-fi radio in chill mode</label>
    </div>`);
  const bind = (id, key, after) => { const e = $(id); if (e) e.onchange = () => { fxPrefs()[key] = e.checked; savePrefs(); after(); sfx("pop"); }; };
  bind("#sAmbient", "ambient", ambScene);
  bind("#sCursorFx", "cursorfx", lanternSync);
  bind("#sReveals", "reveals", () => {});
  bind("#sChaosEv", "chaosEvents", () => { if (CX.busy) cxEnd(); CX.v = 0; cxRender(); });
  bind("#sLofi", "lofi", lfSync);
  $("#lofiPill").onclick = () => {
    const f = fxPrefs();
    if (LF.on) { f.lofi = false; }
    else { f.lofi = true; if (!f.sound) { f.sound = true; toast("Sounds on 🔊"); } }
    savePrefs(); renderFxUI(); lfSync();
  };
  $("#chaosMeter").onclick = () => toast(CX.busy ? `${CX.busy.ic} ${CX.busy.name}!` : Date.now() < CX.cool ? "🌀 the chaos meter is cooling down…" : `🌀 chaos meter: ${Math.round(CX.v)}%. click, pick and reroll to fill it!`);
  // the sound and volume controls also steer the radio
  for (const id of ["#sSound", "#soundBtn"]) { const e = $(id); if (e) e.addEventListener(id === "#sSound" ? "change" : "click", () => setTimeout(lfSync, 0)); }
  ambMount(); renderFxUI(); mdApply();
  setInterval(mdTick, 1000);
  addEventListener("resize", () => { clearTimeout(MD.rsz); MD.rsz = setTimeout(ambSize, 200); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) ambRun(false); else ambRun(true); lfSync(); });
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", () => { ambScene(); cxRender(); });
  // browsers only start audio after a click: retry the radio on the first one
  document.addEventListener("pointerdown", () => { if (lfWant() && LF.ctx && LF.ctx.state !== "running") LF.ctx.resume(); }, true);
});
