"use strict";
/* =====================================================================
   fx.js: visual modes (cute / chaos / silly / chill), sound effects and
   spin animations. Everything here is looks & sounds only; the odds
   engine in app.js never reads any of it.
   ===================================================================== */

const FX_MODES = {
  cute:  {ic: "🌸", name: "Cute",  sub: "what should we play? :3"},
  chaos: {ic: "🌀", name: "Chaos", sub: "WHAT SHOULD WE PLAY?!?!"},
  silly: {ic: "🤪", name: "Silly", sub: "wat do we play :P"},
  chill: {ic: "🍵", name: "Chill", sub: "what should we play?"},
};
const FX_DEFAULTS = {mode: "cute", sound: true, volume: 55, spin: "reel"};
function fxPrefs() {
  const f = PREFS.fx = PREFS.fx || {};
  for (const [k, v] of Object.entries(FX_DEFAULTS)) if (!(k in f)) f[k] = v;
  return f;
}
const fxMode = () => fxPrefs().mode;

/* ---------------------------------------------------------- sound engine (synthesized, no files) */
let AC = null;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (AC.state === "suspended") AC.resume();
  return AC;
}
function tone({f = 440, to = null, d = 0.12, type = "sine", v = 0.25, at = 0, attack = 0.005, vib = 0}) {
  const c = audio(); if (!c) return;
  const t = c.currentTime + at, vol = v * fxPrefs().volume / 100;
  if (vol <= 0) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  if (vib) {   // wobbly pitch, for boings
    const l = c.createOscillator(), lg = c.createGain();
    l.frequency.value = vib; lg.gain.value = f * 0.12;
    l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + d + 0.05);
  }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + d + 0.05);
}
function noise({d = 0.2, v = 0.2, at = 0, hp = 800}) {
  const c = audio(); if (!c) return;
  const t = c.currentTime + at, vol = v * fxPrefs().volume / 100;
  if (vol <= 0) return;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * d), c.sampleRate), data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource(), flt = c.createBiquadFilter(), g = c.createGain();
  src.buffer = buf; flt.type = "highpass"; flt.frequency.value = hp;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  src.connect(flt).connect(g).connect(c.destination); src.start(t);
}
const arp = (notes, o = {}) => notes.forEach((f, i) => tone(Object.assign({f, d: 0.25, at: i * (o.step || 0.08)}, o)));
const SOUNDS = {
  cute: {
    tick:   () => tone({f: 1250 + Math.random() * 250, d: 0.04, type: "triangle", v: 0.1}),
    win:    () => arp([523, 659, 784, 1047], {type: "sine", v: 0.2}),
    up:     () => { tone({f: 660, d: 0.1, v: 0.16}); tone({f: 880, d: 0.14, v: 0.16, at: 0.07}); },
    down:   () => { tone({f: 520, d: 0.1, v: 0.14}); tone({f: 390, d: 0.16, v: 0.14, at: 0.07}); },
    pop:    () => tone({f: 900, to: 1500, d: 0.08, v: 0.16}),
    trophy: () => arp([784, 988, 1175, 1568], {type: "triangle", v: 0.18, d: 0.3, step: 0.1}),
    mode:   () => tone({f: 700, to: 1300, d: 0.16, v: 0.18}),
    nope:   () => tone({f: 300, to: 200, d: 0.2, type: "triangle", v: 0.18}),
  },
  chaos: {
    tick:   () => tone({f: 150 + Math.random() * 1800, d: 0.035, type: "square", v: 0.06}),
    win:    () => { noise({d: 0.4, v: 0.22, hp: 300}); tone({f: 1800, to: 70, d: 0.55, type: "sawtooth", v: 0.13});
                    [262, 330, 392, 523, 659].forEach(f => tone({f: f * (0.98 + Math.random() * 0.05), d: 0.7, type: "sawtooth", v: 0.05, at: 0.3})); },
    up:     () => tone({f: 250, to: 2000, d: 0.12, type: "square", v: 0.09}),
    down:   () => tone({f: 2000, to: 100, d: 0.18, type: "square", v: 0.09}),
    pop:    () => tone({f: 200 + Math.random() * 1200, d: 0.06, type: "square", v: 0.09}),
    trophy: () => { noise({d: 0.2, v: 0.15, hp: 2000}); arp([392, 523, 784, 1047, 1568], {type: "square", v: 0.08, step: 0.06}); },
    mode:   () => { noise({d: 0.45, v: 0.2, hp: 200}); tone({f: 60, to: 1800, d: 0.45, type: "sawtooth", v: 0.12}); },
    nope:   () => { noise({d: 0.3, v: 0.25, hp: 100}); tone({f: 90, d: 0.3, type: "sawtooth", v: 0.15}); },
  },
  silly: {
    tick:   () => tone({f: 300 + Math.random() * 500, to: 180, d: 0.07, v: 0.15}),
    win:    () => { tone({f: 250, to: 1400, d: 0.4, v: 0.18}); tone({f: 180, to: 520, d: 0.5, v: 0.2, at: 0.42, vib: 18}); },
    up:     () => tone({f: 300, to: 900, d: 0.18, v: 0.18, vib: 14}),
    down:   () => { tone({f: 400, to: 300, d: 0.3, type: "sawtooth", v: 0.07, vib: 6}); tone({f: 300, to: 180, d: 0.5, type: "sawtooth", v: 0.07, at: 0.3, vib: 6}); },
    pop:    () => { tone({f: 950, to: 480, d: 0.11, type: "sawtooth", v: 0.1}); tone({f: 1200, to: 600, d: 0.1, type: "square", v: 0.04}); },   // quack
    trophy: () => { arp([523, 659, 784], {v: 0.18, step: 0.12}); tone({f: 180, to: 600, d: 0.6, v: 0.18, at: 0.4, vib: 20}); },
    mode:   () => { tone({f: 950, to: 480, d: 0.11, type: "sawtooth", v: 0.1}); tone({f: 950, to: 480, d: 0.11, type: "sawtooth", v: 0.1, at: 0.16}); },
    nope:   () => tone({f: 200, to: 90, d: 0.6, type: "sawtooth", v: 0.08, vib: 7}),
  },
  chill: {
    tick: () => {}, pop: () => {}, up: () => {}, down: () => {},
    win:    () => tone({f: 440, d: 0.9, v: 0.1, attack: 0.08}),
    trophy: () => tone({f: 660, d: 0.9, v: 0.1, attack: 0.08}),
    mode:   () => tone({f: 330, d: 0.7, v: 0.08, attack: 0.1}),
    nope:   () => tone({f: 220, d: 0.5, v: 0.08, attack: 0.05}),
  },
};
function sfx(name) {
  if (!fxPrefs().sound) return;
  const set = SOUNDS[fxMode()] || SOUNDS.cute;
  (set[name] || SOUNDS.cute[name] || (() => {}))();
}

/* ---------------------------------------------------------- celebrations */
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function particle(text, x, y, cls, vars) {
  const s = document.createElement("span");
  s.className = cls; s.textContent = text;
  s.style.left = x + "px"; s.style.top = y + "px";
  for (const [k, v] of Object.entries(vars)) s.style.setProperty(k, v);
  document.body.appendChild(s);
  setTimeout(() => s.remove(), 2600);
  return s;
}
function burst(el, bits, n = 18) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, d = 80 + Math.random() * 160;
    particle(bits[i % bits.length], r.left + r.width * (0.2 + Math.random() * 0.6), r.top + r.height * (0.3 + Math.random() * 0.4), "spark",
      {"--dx": Math.cos(a) * d + "px", "--dy": Math.sin(a) * d - 40 + "px", "--rot": (Math.random() * 360 - 180) + "deg"});
  }
}
function confetti(n = 90) {
  const cols = ACCENTS.map(a => `var(--ctp-${a})`), W = innerWidth, H = innerHeight;
  for (let i = 0; i < n; i++) {
    const s = particle("", W / 2 + (Math.random() - 0.5) * 200, H * 0.35, "confetti",
      {"--dx": (Math.random() - 0.5) * W * 1.1 + "px", "--dy": (Math.random() * 0.9 + 0.1) * H + "px", "--rot": (Math.random() * 1440 - 720) + "deg"});
    s.style.background = cols[i % cols.length];
    s.style.animationDuration = 1.2 + Math.random() * 1.2 + "s";
  }
}
function emojiRain(n = 28) {
  const bits = ["🦆", "🐸", "🍕", "🧀", "🥔", "🐟", "🍌", "🦀", "🐧", "🥒", "🤡", "🧦"];
  for (let i = 0; i < n; i++) {
    const s = particle(bits[Math.floor(Math.random() * bits.length)], Math.random() * innerWidth, -40, "rain",
      {"--dx": (Math.random() - 0.5) * 120 + "px", "--rot": (Math.random() * 720 - 360) + "deg"});
    s.style.animationDuration = 1.4 + Math.random() * 1.3 + "s";
    s.style.animationDelay = Math.random() * 0.5 + "s";
    s.style.fontSize = 18 + Math.random() * 22 + "px";
  }
}
function shake() {
  document.body.classList.remove("shake"); void document.body.offsetWidth; document.body.classList.add("shake");
  setTimeout(() => document.body.classList.remove("shake"), 600);
}
function celebrate(el, big) {
  if (reducedMotion()) return;
  const m = fxMode();
  if (m === "cute") burst(el, ["✨", "💖", "⭐", "🌸", "💫", "♡"], big ? 26 : 16);
  else if (m === "chaos") { confetti(big ? 140 : 70); shake(); }
  else if (m === "silly") { emojiRain(big ? 40 : 22); burst(el, ["🦆", "🤪", "✨"], 10); }
}
// favorites etc. in app.js call sparkles(): make it follow the visual mode
sparkles = el => celebrate(el, false);

/* ---------------------------------------------------------- silly / chaos announcer lines */
const ANNOUNCE = {
  silly: ["THE COUNCIL OF CATS HAS DECIDED:", "the duck has spoken 🦆", "a wizard told me to pick:", "beep boop, the computer says:",
          "after 0.3 seconds of careful thought:", "your fortune cookie reads:", "certified banger alert:", "the potato chose this one 🥔",
          "i asked my goldfish and it said:", "no take-backsies:", "drumroll please… 🥁"],
  chaos: ["!!! THE VOID HAS CHOSEN !!!", "ERROR 404: INDECISION NOT FOUND", "⚠️ REALITY HAS COLLAPSED INTO:", "THE DICE ARE ON FIRE 🔥",
          "ENTROPY DEMANDS:", "THE SIMULATION HAS SELECTED:", "☄️ IMPACT IMMINENT:"],
};
let lastAnnounce = {appid: null, line: ""};
on("chosen", g => {
  const lines = ANNOUNCE[fxMode()];
  lastAnnounce = {appid: g.appid, line: lines ? lines[Math.floor(Math.random() * lines.length)] : ""};
});
on("resultHeadline", g => (lastAnnounce.appid === g.appid && lastAnnounce.line && ANNOUNCE[fxMode()])
  ? `<div class="announcer">${esc(lastAnnounce.line)}</div>` : "");

/* ---------------------------------------------------------- spinners */
async function wheelSpin(g, filter) {
  const cands = (filter ? POOL.filter(filter) : POOL).map(x => [x, ODDS.get(x.appid) || 0]).sort((a, b) => b[1] - a[1]);
  const top = cands.slice(0, 11), rest = cands.slice(11);
  const slices = top.map(([x, p]) => ({g: x, p, name: x.name}));
  if (rest.length) slices.push({g: null, p: rest.reduce((s, r) => s + r[1], 0), name: `${rest.length} more…`});
  // keep every slice visible: at least 3% of the wheel
  const tot = slices.reduce((s, x) => s + x.p, 0);
  slices.forEach(x => x.w = Math.max(0.03, x.p / tot));
  const more = slices.find(x => !x.g); if (more) more.w = Math.min(more.w, 0.3);   // keep the "N more…" slice from eating the wheel
  const wt = slices.reduce((s, x) => s + x.w, 0);
  let acc = 0;
  slices.forEach(x => { x.w = x.w / wt * Math.PI * 2; x.a = acc; acc += x.w; });
  const target = slices.find(x => x.g && x.g.appid === g.appid) || slices[slices.length - 1];

  const box = $("#result");
  box.innerHTML = `<div class="wheelwrap"><div class="wheelbox"><canvas width="760" height="760"></canvas><div class="wpointer">▼</div><div class="whub"><svg class="cat"><use href="#${fxMode() === "silly" ? "cat-silly" : "cat"}"/></svg></div></div><div class="wlabel"></div></div>`;
  const cv = box.querySelector("canvas"), ctx = cv.getContext("2d"), lbl = box.querySelector(".wlabel");
  const css = getComputedStyle(document.documentElement);
  const cols = ACCENTS.map(a => css.getPropertyValue("--ctp-" + a).trim());
  const ink = css.getPropertyValue("--ctp-crust").trim(), line = css.getPropertyValue("--ctp-base").trim();
  const C = 380, R = 370, P = -Math.PI / 2;
  const draw = rot => {
    ctx.clearRect(0, 0, 760, 760);
    slices.forEach((s, i) => {
      ctx.beginPath(); ctx.moveTo(C, C); ctx.arc(C, C, R, rot + s.a, rot + s.a + s.w); ctx.closePath();
      ctx.fillStyle = s.g ? cols[(i * 3) % cols.length] : css.getPropertyValue("--ctp-surface2").trim();
      ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = line; ctx.stroke();
      if (s.w > 0.12) {
        ctx.save(); ctx.translate(C, C); ctx.rotate(rot + s.a + s.w / 2);
        ctx.fillStyle = ink; ctx.font = "800 22px " + css.getPropertyValue("--font");
        ctx.textAlign = "right"; ctx.textBaseline = "middle";
        const t = s.name.length > 20 ? s.name.slice(0, 19) + "…" : s.name;
        ctx.fillText(t, R - 22, 0); ctx.restore();
      }
    });
  };
  const under = rot => {
    const th = ((P - rot) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    return slices.find(s => th >= s.a && th < s.a + s.w) || slices[0];
  };
  const frac = 0.2 + Math.random() * 0.6;
  let end = P - target.a - frac * target.w;
  while (end < Math.PI * 2 * 5) end += Math.PI * 2;
  const dur = fxMode() === "chaos" ? 3000 : 4200, t0 = performance.now();
  let last = null;
  await new Promise(res => {
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 4);
      const rot = end * e; draw(rot);
      const s = under(rot);
      if (s !== last) { last = s; lbl.textContent = s.name; emit("spinTick"); }
      if (k < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
  if (!target.g) { lbl.innerHTML = `…and from the rest, it's <b>${esc(g.name)}</b>!`; await sleep(900); }
  else await sleep(350);
}
const SPINNERS = {reel: reelSpin, wheel: wheelSpin, instant: async () => {}};
function applySpin() { SPINNER = SPINNERS[fxPrefs().spin] || reelSpin; }

/* ---------------------------------------------------------- chaos cursor trail */
let trailT = 0;
document.addEventListener("mousemove", e => {
  if (fxMode() !== "chaos" || reducedMotion() || fxPrefs().cursorfx === false) return;
  const now = performance.now(); if (now - trailT < 35) return; trailT = now;
  const s = particle("", e.clientX, e.clientY, "trail", {});
  s.style.background = `var(--ctp-${ACCENTS[Math.floor(Math.random() * ACCENTS.length)]})`;
});

/* ---------------------------------------------------------- mode switching + UI */
function swapCats() {
  const want = fxMode() === "silly" ? "#cat-silly" : "#cat";
  for (const u of $$("use")) { const h = u.getAttribute("href"); if ((h === "#cat" || h === "#cat-silly") && h !== want) u.setAttribute("href", want); }
}
function renderFxUI() {
  const f = fxPrefs();
  $("#fxBtn span").textContent = FX_MODES[f.mode].ic;
  $("#fxBtn").title = `Visual mode: ${FX_MODES[f.mode].name} (F to switch)`;
  $("#soundBtn span").textContent = f.sound ? "🔊" : "🔇";
  $("#soundBtn").title = f.sound ? "Sound on" : "Sound off";
  $(".brand small").textContent = FX_MODES[f.mode].sub;
  $("#sFx").innerHTML = Object.entries(FX_MODES).map(([k, m]) => `<button data-v="${k}" class="${f.mode === k ? "on" : ""}">${m.ic} ${m.name}</button>`).join("");
  for (const b of $$("#sSpin button")) b.classList.toggle("on", b.dataset.v === f.spin);
  $("#sSound").checked = f.sound; $("#sVolume").value = f.volume;
}
function setFxMode(m, announce) {
  const f = fxPrefs();
  f.mode = FX_MODES[m] ? m : "cute";
  document.documentElement.dataset.fx = f.mode;
  swapCats(); renderFxUI(); savePrefs();
  emit("fxMode", f.mode);
  if (announce) { toast(`${FX_MODES[f.mode].ic} ${FX_MODES[f.mode].name} mode!`); sfx("mode"); celebrate($("#fxBtn"), false); }
}
// keep the right cat after re-renders
const _renderResult = renderResult; renderResult = function () { _renderResult(); swapCats(); };
const _renderList = renderList; renderList = function () { _renderList(); swapCats(); };

on("spinTick", () => sfx("tick"));
on("picked", () => { sfx("win"); celebrate($(".rcard h2"), true); });
on("pick3", () => sfx("pop"));
on("vote", (k, key, lv) => sfx(lv > 0 ? "up" : lv < 0 ? "down" : "pop"));
on("fav", (g, onn) => sfx(onn ? "up" : "pop"));
on("key", e => {
  if (e.key === "f" || e.key === "F") { const ks = Object.keys(FX_MODES); setFxMode(ks[(ks.indexOf(fxMode()) + 1) % ks.length], true); }
  if (e.key === "d" || e.key === "D") $("#themeBtn").click();
});
on("init", () => {
  const f = fxPrefs();
  document.documentElement.dataset.fx = f.mode;
  applySpin(); swapCats(); renderFxUI();
  $("#fxBtn").onclick = () => { const ks = Object.keys(FX_MODES); setFxMode(ks[(ks.indexOf(fxMode()) + 1) % ks.length], true); };
  $("#soundBtn").onclick = () => { f.sound = !fxPrefs().sound; PREFS.fx.sound = f.sound; renderFxUI(); savePrefs(); if (f.sound) sfx("pop"); toast(f.sound ? "Sounds on 🔊" : "Shh… sounds off 🔇"); };
  $("#sFx").onclick = e => { const b = e.target.closest("button"); if (b) setFxMode(b.dataset.v, true); };
  $("#sSpin").onclick = e => { const b = e.target.closest("button"); if (!b) return; fxPrefs().spin = b.dataset.v; applySpin(); renderFxUI(); savePrefs(); sfx("pop"); };
  $("#sSound").onchange = e => { fxPrefs().sound = e.target.checked; renderFxUI(); savePrefs(); };
  let vT;
  $("#sVolume").oninput = e => { fxPrefs().volume = +e.target.value; clearTimeout(vT); vT = setTimeout(() => { sfx("pop"); savePrefs(); }, 120); };
});
