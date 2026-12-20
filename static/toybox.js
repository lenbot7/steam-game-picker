"use strict";
/* =====================================================================
   toybox.js: 🧸 the toy box (Y) with bubble wrap, roast my library and
   the game lab, plus seasonal weather and a title that waves.
   Looks and sounds only: nothing in here changes the odds.
   ===================================================================== */

const TOYS = {
  bubbles: {ic: "🫧", name: "Bubble wrap"},
  roast:   {ic: "🔥", name: "Roast my library"},
  lab:     {ic: "🧪", name: "Game lab"},
};
let toyNow = "bubbles";
function openToybox(which) {
  const d = $("#toyDlg");
  if (which) toyNow = which;
  renderToy();
  if (!d.open) d.showModal();
  cnt("toybox", 1); savePrefs();
}
function renderToy() {
  $("#toySeg").innerHTML = Object.entries(TOYS).map(([k, t]) => `<button data-toy="${k}" class="${k === toyNow ? "on" : ""}">${t.ic} ${t.name}</button>`).join("");
  ({bubbles: renderBubbles, roast: renderRoast, lab: renderLab})[toyNow]();
}

/* ---------------------------------------------------------- 🫧 bubble wrap */
function renderBubbles() {
  const n = C().bubbles || 0;
  $("#toyBody").innerHTML = `<div class="toyhint">For when the rerolls get too much. Pop them all. <span class="dim">${n.toLocaleString()} popped so far</span></div>
    <div class="wrap" id="wrap">${Array.from({length: 48}, (_, i) => `<button class="bub" data-b="${i}" aria-label="bubble"></button>`).join("")}</div>
    <div class="actions" style="justify-content:center"><button class="btn" data-newsheet>🫧 New sheet</button></div>`;
}
function popBubble(b) {
  if (b.classList.contains("popped")) return;
  b.classList.add("popped");
  snd(() => { noise({d: 0.05, v: 0.22, hp: 900 + Math.random() * 1600}); tone({f: 1400 + Math.random() * 900, d: 0.03, type: "sine", v: 0.04}); });
  const n = cnt("bubbles", 1);
  if (n % 10 === 0) savePrefs();
  if (!$("#wrap .bub:not(.popped)")) {
    savePrefs(); checkTrophies();
    say(pickOne(["ahh, so relaxing :3", "all popped! feel better?", "the cat approves of this activity"]), 2600, true);
    if (!reducedMotion()) burst($("#wrap"), ["🫧", "✨", "💗"], 12);
    setTimeout(() => { if ($("#toyDlg").open && toyNow === "bubbles") renderBubbles(); }, 1200);
  }
}

/* ---------------------------------------------------------- 🔥 roast my library (gently) */
function roasts() {
  const games = LIB.filter(g => g.type === "game" || g.type === "unknown");
  const out = [], mins = games.reduce((s, g) => s + g.playtime, 0), c = C();
  const never = games.filter(g => !g.playtime), inst = games.filter(g => g.installed);
  const instNever = inst.filter(g => !g.playtime);
  const top = [...games].sort((a, b) => b.playtime - a.playtime)[0];
  const blink = games.filter(g => g.playtime > 0 && g.playtime < 30);
  const stale = games.filter(g => g.installed && g.last_played && NOW() - g.last_played > 365 * DAY);
  if (games.length >= 10 && never.length / games.length > 0.3)
    out.push(`You own ${games.length} games and ${never.length} of them have never been opened. Your backlog has a backlog.`);
  if (instNever.length >= 3) out.push(`${instNever.length} games are installed and never played. They're just sitting on your drive, paying rent.`);
  if (top && mins > 600 && top.playtime / mins > 0.25) out.push(`${Math.round(top.playtime / mins * 100)}% of your playtime is ${top.name}. Everything else in your library is a decoration.`);
  if (blink.length >= 3) out.push(`${blink.length} games got less than half an hour before you gave up. Speed-dating, but for games.`);
  if (stale.length >= 2) out.push(`${stale.length} installed games haven't been touched in over a year. They remember you, though.`);
  if ((c.rerolls || 0) >= 20 && (c.rerolls || 0) > (c.picks || 0) * 1.5) out.push(`You've rerolled ${c.rerolls} times. The hat would like a word.`);
  if ((c.maxRerollStreak || 0) >= 8) out.push(`Your longest reroll streak is ${c.maxRerollStreak}. That's not choosing, that's window shopping.`);
  if ((c.dnp || 0) >= 3) out.push(`You pressed the button that says DO NOT PRESS ${c.dnp} times. We need to talk about authority.`);
  if ((c.pets || 0) >= 50) out.push(`You've pet the cat ${c.pets} times and played… well. Priorities, I guess.`);
  const old = games.filter(g => g.release_year && g.release_year < 2012).length;
  if (old >= 5) out.push(`${old} of your games are older than some of your socks. Vintage collector, huh?`);
  const tagHours = sumBy(games, g => g.tags.slice(0, 4).filter(t => !GENERIC_TAGS.has(t)), g => g.playtime).filter(x => x[1]);
  if (tagHours.length && mins > 300) out.push(`Most of your hours go to ${tagHours[0][0]}. Bold of you to own anything else.`);
  const free = games.filter(g => g.is_free || (g.tags || []).includes("Free to Play")).length;
  if (free >= 5) out.push(`${free} free-to-play games. A connoisseur of "it was free, so why not".`);
  if (!out.length) out.push("Honestly? Your library is pretty reasonable. The cat is disappointed it has nothing to roast.");
  return out;
}
function renderRoast() {
  const all = roasts(), pickN = [...all].sort(() => Math.random() - 0.5).slice(0, 4);
  $("#toyBody").innerHTML = `<div class="toyhint">The cat looked at your library. It has notes. 🔥 <span class="dim">(all in good fun)</span></div>
    <div class="roasts">${pickN.map((t, i) => `<div class="roastline" style="--d:${i * 0.35}s"><span>🔥</span><span>${esc(t)}</span></div>`).join("")}</div>
    <div class="actions" style="justify-content:center"><button class="btn" data-reroast>🔥 Roast me again</button><button class="btn" data-copyroast>📋 Copy</button></div>`;
  $("#toyBody").dataset.text = pickN.join("\n");
  snd(() => noise({d: 0.4, v: 0.08, hp: 400}));
  cnt("roasts", 1); savePrefs(); checkTrophies();
}

/* ---------------------------------------------------------- 🧪 game lab: mash two of your games together */
const LAB_VERBS = ["befriend", "outsmart", "redecorate", "rescue", "tame", "deliver", "bake for", "negotiate with", "race", "rebuild", "babysit", "interview"];
const LAB_NOUNS = ["a grumpy lighthouse", "forty-two ducks", "a haunted vending machine", "the last sock", "a very small dragon", "an entire bakery",
  "a sleepy volcano", "the moon's landlord", "a robot who only speaks in haiku", "your own past save files", "a suspiciously friendly crab", "a library that moves at night"];
const LAB_TWISTS = ["but every hour the gravity flips", "and the cat is the final boss", "except you're a teapot", "but you can only move when the music plays",
  "and everything is made of cheese", "but it's all happening in one very long elevator ride", "and the save button is a real button you have to find", "but the tutorial never ends"];
function splitName(n) {
  const w = n.replace(/[:\-–—]/g, " ").split(/\s+/).filter(Boolean);
  if (w.length > 1) return [w.slice(0, Math.ceil(w.length / 2)), w.slice(Math.ceil(w.length / 2))];
  const s = w[0] || n, h = Math.ceil(s.length / 2);
  return [[s.slice(0, h)], [s.slice(h)]];
}
let labCur = null;
function labMash() {
  const games = LIB.filter(g => (g.type === "game" || g.type === "unknown") && g.name.length > 2);
  if (games.length < 2) return null;
  const a = pickOne(games); let b = pickOne(games); for (let i = 0; i < 9 && b === a; i++) b = pickOne(games);
  const name = [...splitName(a.name)[0], ...splitName(b.name)[1]].join(" ").replace(/\s+/g, " ").trim();
  const ta = specificTags(a)[0] || "adventure", tb = specificTags(b).find(t => t !== ta) || "puzzle";
  const stars = 2 + Math.floor(Math.random() * 4);
  return {a, b, name, pitch: `A ${ta.toLowerCase()} ${tb.toLowerCase()} game where you ${pickOne(LAB_VERBS)} ${pickOne(LAB_NOUNS)}, ${pickOne(LAB_TWISTS)}.`,
    stars, review: pickOne(["“I'd play it.” (the cat)", "“10/10 would knock off the table.” (the cat)", "“Needs more naps.” (the cat)", "“Game of the year. Any year.” (the cat)", "“I don't get it but I love it.” (the cat)"])};
}
function renderLab(again) {
  if (again || !labCur) labCur = labMash();
  const m = labCur;
  if (!m) { $("#toyBody").innerHTML = `<div class="toyhint">The lab needs at least two games. Load your library first!</div>`; return; }
  $("#toyBody").innerHTML = `<div class="toyhint">Two of your games went into the lab. This came out. 🧪</div>
    <div class="labcard"><div class="labsrc"><span>${esc(m.a.name)}</span><b>+</b><span>${esc(m.b.name)}</span></div>
      <h2 class="labname">${esc(m.name)}</h2><p>${esc(m.pitch)}</p>
      <div class="labstars">${"★".repeat(m.stars)}${"☆".repeat(5 - m.stars)} <span class="dim">${esc(m.review)}</span></div></div>
    <div class="actions" style="justify-content:center"><button class="btn primary" data-labagain>🧪 Mix again</button><button class="btn" data-labcopy>📋 Copy</button></div>`;
  snd(() => { tone({f: 300, to: 1200, d: 0.35, type: "sine", v: 0.07, vib: 8}); sfx("pop"); });
  if (again) { cnt("labs", 1); savePrefs(); checkTrophies(); }
}
async function copyText(text, msg) {
  try { await navigator.clipboard.writeText(text); }
  catch { const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); }
  toast(msg || "Copied! :3"); snd(() => sfx("pop"));
}

/* ================================================================ ❄️ SEASONAL WEATHER (cute & silly mode)
   Snow in December and January, falling leaves in October and November,
   petals in April and May. Off in chill mode, with reduced motion, or in Settings. */
function weatherKind() {
  const m = new Date().getMonth();
  return m === 11 || m === 0 ? "snow" : m === 9 || m === 10 ? "leaves" : m === 3 || m === 4 ? "petals" : null;
}
function renderWeather() {
  $("#weather")?.remove();
  const kind = weatherKind();
  if (!kind || catPrefs().weather === false || !["cute", "silly"].includes(fxMode()) || reducedMotion()) return;
  const bits = {snow: ["❄", "❅", "•", "•", "•"], leaves: ["🍂", "🍁", "🍂"], petals: ["🌸", "💮", "🌸"]}[kind];
  const el = document.createElement("div");
  el.id = "weather"; el.className = "weather " + kind; el.setAttribute("aria-hidden", "true");
  el.innerHTML = Array.from({length: kind === "snow" ? 34 : 14}, (_, i) => {
    const dur = (kind === "snow" ? 9 : 12) + Math.random() * 10;
    return `<span style="left:${(Math.random() * 100).toFixed(1)}%;--dur:${dur.toFixed(1)}s;--delay:${(-Math.random() * dur).toFixed(1)}s;--sz:${(kind === "snow" ? 7 + Math.random() * 9 : 13 + Math.random() * 8).toFixed(0)}px;--sway:${(20 + Math.random() * 50).toFixed(0)}px">${pickOne(bits)}</span>`;
  }).join("");
  document.body.appendChild(el);
}

/* ================================================================ 〰️ click the title three times */
let titleClicks = [];
function waveTitle() {
  const box = $(".brand > div"), tn = [...box.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
  if (!tn || box.querySelector(".wavechar")) return;
  const text = tn.textContent, frag = document.createElement("span");
  frag.className = "wavetext";
  frag.innerHTML = [...text].map((ch, i) => `<span class="wavechar" style="--i:${i}">${ch === " " ? "&nbsp;" : esc(ch)}</span>`).join("");
  tn.replaceWith(frag);
  snd(() => arp([523, 659, 784, 1047, 784, 659, 523], {type: "triangle", v: 0.05, d: 0.09, step: 0.06}));
  cnt("waves", 1); savePrefs(); checkTrophies();
  setTimeout(() => frag.replaceWith(document.createTextNode(text)), 1700);
}

/* ================================================================ trophies, wiring */
TROPHIES.push(
  {id: "bubbles",  ic: "🫧", name: "Pop pop pop",      desc: "Pop 100 bubbles in the toy box",   test: c => (c.bubbles || 0) >= 100},
  {id: "roasted",  ic: "🔥", name: "Well done",        desc: "Get your library roasted",          test: c => (c.roasts || 0) >= 1},
  {id: "mad",      ic: "🧪", name: "Mad scientist",    desc: "Mix 10 games in the game lab",      test: c => (c.labs || 0) >= 10},
  {id: "wave",     ic: "〰️", name: "Hello, title",     desc: "Find the title's secret",           test: c => (c.waves || 0) >= 1},
);
on("key", e => { if (e.key.toLowerCase() === "y") { e.preventDefault(); openToybox(); } });
on("fxMode", renderWeather);

(() => {
  $("#askBtn").insertAdjacentHTML("beforebegin", `<button class="icon-btn theme-btn" id="toyBtn" title="Toy box (Y)"><span>🧸</span></button>`);
  $(".keys").insertAdjacentHTML("beforeend", `<span class="kbd2">Y</span><span>Toy box: bubble wrap, roasts, game lab</span>`);
  $("#sChatty").closest(".row").insertAdjacentHTML("beforeend", `<label class="toggle" style="flex:none"><input type="checkbox" id="sWeather"><span class="sw"></span>Seasonal weather</label>`);
  document.body.insertAdjacentHTML("beforeend", `
    <dialog id="toyDlg" style="width:min(620px,94vw)"><div class="dh"><svg class="cat"><use href="#cat"/></svg><h3>Toy box</h3><button class="icon-btn" data-dlg-close>✕</button></div>
      <div class="db"><div class="seg" id="toySeg" style="align-self:center"></div><div id="toyBody" class="toybody"></div></div></dialog>`);
})();
const _renderCatSettingsToy = renderCatSettings;
renderCatSettings = function () { _renderCatSettingsToy(); $("#sWeather").checked = catPrefs().weather !== false; };

on("init", () => {
  $("#toyBtn").onclick = () => openToybox();
  $("#sWeather").onchange = e => { catPrefs().weather = e.target.checked; savePrefs(); renderWeather(); };
  $(".brand > div").addEventListener("click", () => {
    const now = Date.now(); titleClicks = titleClicks.filter(t => now - t < 1200); titleClicks.push(now);
    if (titleClicks.length >= 3) { titleClicks = []; waveTitle(); }
  });
  document.addEventListener("click", e => {
    const t = e.target.closest("[data-toy]"); if (t) { toyNow = t.dataset.toy; renderToy(); snd(() => sfx("tick")); }
    const b = e.target.closest(".bub"); if (b) popBubble(b);
    if (e.target.closest("[data-newsheet]")) renderBubbles();
    if (e.target.closest("[data-reroast]")) renderRoast();
    if (e.target.closest("[data-copyroast]")) copyText("The cat roasted my game library:\n" + $("#toyBody").dataset.text, "Copied! Show your friends (if you dare)");
    if (e.target.closest("[data-labagain]")) renderLab(true);
    if (e.target.closest("[data-labcopy]") && labCur) copyText(`🧪 ${labCur.name}\n${labCur.pitch}\n${"★".repeat(labCur.stars)}${"☆".repeat(5 - labCur.stars)} ${labCur.review}`);
  });
  renderWeather();
});
