"use strict";
/* =====================================================================
   catbrain.js: the cat, all grown up. Looks & feelings only: nothing in
   here changes the odds.
   · 🐈 a desk cat that lives along the bottom of the window. It walks,
     sits, grooms, loafs, naps, stretches, pounces, gets the zoomies, sits
     on your picks, brings you gifts, and can be picked up and thrown
     (it lands on its feet)
   · 💗 needs (food, energy, fun, love) that drift over time, a mood that
     shows on its face, blinking, and a bond that grows as you hang out
   · 🧬 a personality (playful, cuddly, sassy, lazy, curious) shaped by how
     you treat it, memories, and a diary it writes every day
   · 💬 talk to it (K): it understands a lot and can find games for you
   · 🔴 a laser pointer (L) and a 🧶 yarn ball you can throw
   ===================================================================== */

const DC = {el: null, body: null, svg: null, emo: null, carry: null, x: 200, y: 0, face: 1, act: null, cls: "", raf: 0, tl: 0,
  think: 0, held: false, drag: null, zoom: false, sleeping: false, wasNap: false, mx: -1, my: -1, mT: 0, lastBeg: 0, lastAttn: 0, lastGift: 0};
const DC_W = 84, DC_H = 56, DC_FEET = 53.4;
const dcOn = () => catPrefs().desk !== false;
const dcXMax = () => Math.max(10, innerWidth - DC_W - 4);
const dcFloor = () => innerHeight - DC_FEET - 2;
const dcHeadX = () => DC.x + (DC.face > 0 ? 64 : 20);
const dcStill = () => reducedMotion();

/* ================================================================ 💗 LIFE: needs, mood, bond, personality */
const CL_NEEDS = {food: 75, energy: 80, fun: 65, love: 70};
const CL_TRAITS = {playful: 50, cuddly: 50, sassy: 30, lazy: 45, curious: 55};
const CL_DEF = {xp: 0, born: 0, seen: 0, t: 0, visits: 0, streak: 0, lastDay: "", day: null, diary: [], chats: 0, pounces: 0, bats: 0,
  gifts: 0, giftDay: "", giftsToday: 0, tricks: 0, perches: 0, naps: 0, tosses: 0, brushes: 0, bowlT: 0, fav: 0, xpDay: "", xpCaps: {}, gotcha: ""};
function catLife() {
  const L = PREFS.catLife = PREFS.catLife || {};
  for (const [k, v] of Object.entries(CL_DEF)) if (!(k in L)) L[k] = clone(v);
  L.needs = L.needs || {}; for (const [k, v] of Object.entries(CL_NEEDS)) if (typeof L.needs[k] !== "number") L.needs[k] = v;
  L.traits = L.traits || {}; for (const [k, v] of Object.entries(CL_TRAITS)) if (typeof L.traits[k] !== "number") L.traits[k] = v;
  if (!L.born) L.born = Date.now();
  return L;
}
const clDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const NEED_INFO = {food: {ic: "🐟", name: "Food"}, energy: {ic: "⚡", name: "Energy"}, fun: {ic: "🧶", name: "Fun"}, love: {ic: "💗", name: "Love"}};
function needAdd(k, d) { const n = catLife().needs; n[k] = clamp(n[k] + d, 0, 100); }
let lastNeedSave = 0;
function needsTick() {
  const L = catLife(), now = Date.now(), n = L.needs;
  const h = L.t ? Math.max(0, (now - L.t) / 3.6e6) : 0; L.t = now;
  if (h > 0.2) {           // the app was closed: the cat looked after itself (mostly)
    const down = (k, rate, floor) => { if (n[k] > floor) n[k] = Math.max(floor, n[k] - rate * h); };
    down("food", 4, 28); down("fun", 6, 35); down("love", 4, 30);
    n.energy = Math.min(92, n.energy + 25 * h);
  } else if (h > 0) {
    const asleep = napping || DC.sleeping;
    n.food -= 5 * h; n.fun -= (asleep ? 2 : 7) * h; n.love -= (asleep ? 1 : 4.5) * h;
    n.energy += (asleep ? 45 : -6) * h;
  }
  for (const k in n) n[k] = clamp(n[k], 0, 100);
  if (document.visibilityState === "visible") L.seen = now;
  const d = dayRoll(); d.mood += (n.food + n.energy + n.fun + n.love) / 4; d.moodN++;
  if (now - lastNeedSave > 60000) { lastNeedSave = now; savePrefs(); }
}

const MOODS = {
  joyful: {ic: "😻", name: "over the moon", face: "happy"},
  happy:  {ic: "😺", name: "happy", face: null},
  okay:   {ic: "🐱", name: "doing okay", face: null},
  hungry: {ic: "🙀", name: "hungry", face: "wow"},
  sleepy: {ic: "😪", name: "sleepy", face: "sleepy"},
  bored:  {ic: "😼", name: "bored", face: "meh"},
  lonely: {ic: "😿", name: "lonely", face: "sad"},
  grumpy: {ic: "😾", name: "grumpy", face: "grump"},
  asleep: {ic: "😴", name: "asleep", face: null},
};
function moodKey() {
  if (Date.now() < grumpyUntil) return "grumpy";
  if (napping || DC.sleeping) return "asleep";
  const n = catLife().needs, low = Object.entries(n).sort((a, b) => a[1] - b[1])[0];
  if (low[1] < 22) return {food: "hungry", energy: "sleepy", fun: "bored", love: "lonely"}[low[0]];
  const avg = (n.food + n.energy + n.fun + n.love) / 4;
  return avg >= 78 ? "joyful" : avg >= 55 ? "happy" : "okay";
}
const moodOf = () => MOODS[moodKey()];

const BOND = [
  {xp: 0,    name: "New roommate", perk: "Says hi and watches your mouse"},
  {xp: 25,   name: "Acquaintance", perk: "Slow blinks at you (cat for “i love you”)"},
  {xp: 70,   name: "Friendly",     perk: "Brings you gifts: hidden gems from your library"},
  {xp: 140,  name: "Buddy",        perk: "Sits on your picks"},
  {xp: 240,  name: "Pal",          perk: "Does tricks when you ask (sit, spin, high five…)"},
  {xp: 380,  name: "Good friend",  perk: "Runs over to say hi when you come back"},
  {xp: 560,  name: "Close friend", perk: "Makes biscuits when it's happy"},
  {xp: 800,  name: "Best friend",  perk: "Follows your mouse around"},
  {xp: 1100, name: "Family",       perk: "Naps on your picks"},
  {xp: 1500, name: "Soulmate",     perk: "A golden star for its hat collection"},
];
function bondInfo() {
  const xp = catLife().xp; let i = 0;
  while (i < BOND.length - 1 && xp >= BOND[i + 1].xp) i++;
  const next = BOND[i + 1];
  return {lv: i + 1, name: BOND[i].name, xp, next: next ? next.xp : null, frac: next ? (xp - BOND[i].xp) / (next.xp - BOND[i].xp) : 1};
}
const XP_CAPS = {pet: 50, chat: 30, laser: 30, yarn: 25, pick: 25, brush: 20, trick: 20};
function addXP(n, src) {
  const L = catLife(), today = clDay();
  if (L.xpDay !== today) { L.xpDay = today; L.xpCaps = {}; }
  const cap = XP_CAPS[src];
  if (cap != null) { const used = L.xpCaps[src] || 0; n = Math.min(n, cap - used); if (n <= 0) return; L.xpCaps[src] = used + n; }
  const before = bondInfo().lv;
  L.xp += n;
  const after = bondInfo().lv;
  if (after > before) bondUp(after);
}
function bondUp(lv) {
  const b = BOND[lv - 1];
  toast(`💗 Bond level ${lv}: ${b.name}!`);
  say(`we're ${b.name.toLowerCase()} now!! 💗 new: ${b.perk.charAt(0).toLowerCase() + b.perk.slice(1)}`, 5200, true);
  snd(() => { sfx("trophy"); purr(); });
  if (!reducedMotion()) burst($(".catwrap"), ["💗", "💖", "✨", "🐾"], 14);
  dcEmote("💗", 3000); flashFace("love", 2600);
  savePrefs(); checkTrophies(); refreshCatTab(true);
}

const TRAIT_INFO = {
  playful: {ic: "🧶", lo: "calm",        hi: "playful", how: "laser, yarn, zoomies and mini-games"},
  cuddly:  {ic: "🤗", lo: "independent", hi: "cuddly",  how: "pets, brushing and kind words"},
  sassy:   {ic: "💅", lo: "sweet",       hi: "sassy",   how: "rerolls, too many pets and rude words"},
  lazy:    {ic: "🛋️", lo: "energetic",   hi: "lazy",    how: "naps, and leaving it alone"},
  curious: {ic: "🔭", lo: "cautious",    hi: "curious", how: "picks, gifts and new games"},
};
function nudge(k, d) { const T = catLife().traits; T[k] = clamp(T[k] + d, 3, 97); }
function personality() {
  const T = catLife().traits;
  const words = [...Object.entries(T).filter(([, v]) => v >= 65).sort((a, b) => b[1] - a[1]).map(([k]) => TRAIT_INFO[k].hi),
                 ...Object.entries(T).filter(([, v]) => v <= 30).sort((a, b) => a[1] - b[1]).map(([k]) => TRAIT_INFO[k].lo)].slice(0, 3);
  if (!words.length) return "a well-rounded little cat";
  return "a " + (words.length === 1 ? words[0] : words.slice(0, -1).join(", ") + " and " + words[words.length - 1]) + " cat";
}

/* ---------------------------------------------------------- 📔 days & the diary */
function dayRoll() {
  const L = catLife(), today = clDay();
  if (L.day && L.day.d === today) return L.day;
  if (L.day && L.day.d) diaryWrite(L.day);
  L.day = {d: today, picks: 0, pets: 0, treats: 0, pounces: 0, bats: 0, naps: 0, chats: 0, games: [], played: [], mood: 0, moodN: 0};
  return L.day;
}
function dayStat(k, v = 1) {
  const d = dayRoll();
  if (Array.isArray(d[k])) { if (!d[k].includes(v) && d[k].length < 4) d[k].push(v); }
  else d[k] = (d[k] || 0) + v;
}
const daySay = n => n === 1 ? "" : "s";
function diaryText(d, draft) {
  const T = catLife().traits, s = daySay, bits = [];
  if (d.picks) bits.push(`the human asked me to pick ${d.picks} time${s(d.picks)}.${d.games.length ? ` i suggested ${d.games.slice(0, 2).join(" and ")}${d.games.length > 2 ? " and more" : ""}.` : ""}`);
  if (d.played.length) bits.push(`they actually played ${d.played[0]}! ${pickOne(["so proud.", "i supervised.", "i napped through it, but supportively."])}`);
  if (d.pets) bits.push(d.pets >= 25 ? `${d.pets} pets. a historic day.` : `pets received: ${d.pets}. ${d.pets < 6 ? (T.sassy > 60 ? "unacceptable." : "could be more.") : "acceptable."}`);
  if (d.treats) bits.push(`${d.treats} treat${s(d.treats)} 🐟 ${pickOne(["delicious.", "crunchy.", "i'd like more."])}`);
  if (d.pounces) bits.push(`hunted the red dot ${d.pounces} time${s(d.pounces)}. it got away. it always gets away.`);
  if (d.bats) bits.push(`fought the yarn ${d.bats} time${s(d.bats)}. undefeated.`);
  if (d.naps) bits.push(`naps: ${d.naps}. ${pickOne(["not enough.", "a perfect amount.", "i could go for another."])}`);
  if (d.chats) bits.push(`we talked ${d.chats} time${s(d.chats)}. ${T.sassy > 65 ? "they did most of the talking." : "i like our chats."}`);
  if (!bits.length) return "";
  const score = d.moodN ? Math.max(1, Math.round(d.mood / d.moodN / 10)) : 7;
  return `${draft ? "so far today:" : pickOne(["dear diary,", "diary. listen.", "note to self:", "today's report:"])} ${bits.join(" ")} mood: ${score}/10.`;
}
function diaryWrite(d) {
  const L = catLife(), t = diaryText(d); if (!t) return;
  L.diary.unshift({d: d.d, t, m: d.moodN ? Math.round(d.mood / d.moodN) : 70});
  if (L.diary.length > 60) L.diary.length = 60;
}

/* ================================================================ 😺 FACES: moods, blinks, reactions (header cat) */
const FACE_LN = `style="stroke:var(--cat-line)" fill="none" stroke-width="2.6" stroke-linecap="round"`;
const FACE_EYES = `<circle class="look" cx="22" cy="35" r="3.3" style="fill:var(--cat-line)"/><circle class="look" cx="42" cy="35" r="3.3" style="fill:var(--cat-line)"/><circle class="look" cx="23.2" cy="33.8" r="1.1" style="fill:var(--cat-face)"/><circle class="look" cx="43.2" cy="33.8" r="1.1" style="fill:var(--cat-face)"/>`;
const FACE_HALF = `<path d="M18.6 34.8 A3.4 3.4 0 0 0 25.4 34.8Z M38.6 34.8 A3.4 3.4 0 0 0 45.4 34.8Z" style="fill:var(--cat-line)"/><path d="M17.8 34.8 H26.2 M37.8 34.8 H46.2" ${FACE_LN} stroke-width="2"/>`;
const FACE_ART = {
  blink:  {eyes: `<path d="M18.5 35.2 Q22 36.6 25.5 35.2 M38.5 35.2 Q42 36.6 45.5 35.2" ${FACE_LN}/>`},
  happy:  {eyes: `<path d="M18.5 37 Q22 31.2 25.5 37 M38.5 37 Q42 31.2 45.5 37" ${FACE_LN}/>`},
  sleepy: {eyes: FACE_HALF},
  wow:    {eyes: `<circle class="look" cx="22" cy="34.5" r="4.7" style="fill:var(--cat-line)"/><circle class="look" cx="42" cy="34.5" r="4.7" style="fill:var(--cat-line)"/><circle class="look" cx="23.7" cy="32.7" r="1.7" style="fill:var(--cat-face)"/><circle class="look" cx="43.7" cy="32.7" r="1.7" style="fill:var(--cat-face)"/><circle class="look" cx="20.5" cy="36.5" r=".8" style="fill:var(--cat-face)"/><circle class="look" cx="40.5" cy="36.5" r=".8" style="fill:var(--cat-face)"/>`},
  sad:    {eyes: FACE_EYES + `<path d="M17.5 29.6 L24.5 27.3 M39.5 27.3 L46.5 29.6" ${FACE_LN} stroke-width="2"/><path d="M16.8 39.4 q-1.7 2.7 0 3.7 q1.7 -1 0 -3.7z" style="fill:var(--ctp-sky)"/>`, mouth: "M28 44.6 Q32 41.6 36 44.6"},
  grump:  {eyes: FACE_HALF + `<path d="M17.5 28.4 L25 31.4 M39 31.4 L46.5 28.4" ${FACE_LN}/>`, mouth: "M28 44.6 Q32 41.9 36 44.6"},
  love:   {eyes: `<path d="M22 39.6 C15.4 35.2 16.8 29.4 22 32.7 C27.2 29.4 28.6 35.2 22 39.6Z M42 39.6 C35.4 35.2 36.8 29.4 42 32.7 C47.2 29.4 48.6 35.2 42 39.6Z" style="fill:var(--ctp-red)"/>`},
  meh:    {eyes: FACE_HALF, mouth: "M28.5 43.6 H35.5"},
};
const FACE_IDS = new Set(Object.keys(FACE_ART).map(k => "#cat-" + k));
(() => {
  const base = $("symbol#cat"), sprite = base.parentNode;
  for (const [id, art] of Object.entries(FACE_ART)) {
    const s = base.cloneNode(true); s.id = "cat-" + id;
    s.querySelectorAll("circle").forEach(c => c.remove());
    if (art.mouth) { const m = s.querySelector('path[fill="none"]'); if (m) m.setAttribute("d", art.mouth); }
    s.insertAdjacentHTML("beforeend", art.eyes);
    sprite.appendChild(s); CAT_SYMS.push("#cat-" + id);
  }
})();
let faceBlink = false, faceFlash = null, faceFlashT = 0, faceHover = null;
function faceNow() {
  if (faceBlink) return "blink";
  if (faceFlash && Date.now() < faceFlashT) return faceFlash;
  if (faceHover) return faceHover;
  return moodOf().face;
}
function applyFace() {
  const u = $(".catwrap > svg.cat use");
  if (u) {
    const h = u.getAttribute("href");
    if (h === "#cat" || FACE_IDS.has(h)) { const f = faceNow(), want = f ? "#cat-" + f : "#cat"; if (h !== want) u.setAttribute("href", want); }
  }
  if (DC.el) DC.el.dataset.face = faceNow() || "n";
}
let flashT = 0;
function flashFace(f, ms = 1400) { faceFlash = f; faceFlashT = Date.now() + ms; applyFace(); clearTimeout(flashT); flashT = setTimeout(applyFace, ms + 30); }
const _swapCatsCB = swapCats;
swapCats = function () { _swapCatsCB(); applyFace(); };

let blinkT = 0, hoverCatT = 0, slowBlinks = 0;
function doBlink(ms = 130) { faceBlink = true; applyFace(); setTimeout(() => { faceBlink = false; applyFace(); }, ms); }
function scheduleBlink() {
  clearTimeout(blinkT);
  blinkT = setTimeout(() => {
    if (document.visibilityState === "visible" && !reducedMotion()) {
      if (hoverCatT && Date.now() - hoverCatT > 1200 && bondInfo().lv >= 2 && Math.random() < (slowBlinks ? 0.25 : 0.9)) {
        slowBlinks++; doBlink(750);
        if (slowBlinks === 1 || Math.random() < 0.3) say("*slow blink* (that's cat for “i love you”) 💗", 3200);
      } else { doBlink(); if (Math.random() < 0.2) setTimeout(() => doBlink(), 260); }
    }
    scheduleBlink();
  }, 2200 + Math.random() * 4300);
}

/* ================================================================ 🐈 THE DESK CAT: body */
function dcHead(x, y, sleeping) {
  const L = "var(--cat-line)", F = "var(--cat-face)", B = "var(--cat-blush)";
  const heart = cx => `M${cx} ${y + 2.4} c-3.3 -2.3 -3.5 -5 -1.4 -5.4 c.8 -.2 1.2 .4 1.4 1 c.2 -.6 .6 -1.2 1.4 -1 c2.1 .4 1.9 3.1 -1.4 5.4z`;
  const ex1 = x - 3.2, ex2 = x + 5;
  return `<g class="headg${sleeping ? " sleeping" : ""}">
    <path d="M${x - 10.6} ${y - 4} L${x - 9.2} ${y - 17.6} L${x - 1.6} ${y - 10}Z M${x + 2.6} ${y - 10.4} L${x + 10.6} ${y - 17.2} L${x + 11.2} ${y - 3.6}Z" style="fill:${F};stroke:${L}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M${x - 8.6} ${y - 8} L${x - 8} ${y - 14} L${x - 4} ${y - 10.2}Z M${x + 4.6} ${y - 10.2} L${x + 9.1} ${y - 14} L${x + 9.5} ${y - 7}Z" style="fill:${B}"/>
    <path class="acc acc-spooky" d="M${x - 11} ${y - 10.6} Q${x + 1} ${y - 13.6} ${x + 13} ${y - 10.2} L${x + 8} ${y - 11.4} L${x + 4} ${y - 25} L${x - 3.4} ${y - 12}Z" style="fill:var(--ctp-mauve);stroke:${L}" stroke-width="1.2" stroke-linejoin="round"/>
    <ellipse cx="${x}" cy="${y}" rx="12.6" ry="11.2" style="fill:${F};stroke:${L}" stroke-width="2.2"/>
    <ellipse class="eye" cx="${ex1}" cy="${y - 1}" rx="1.7" ry="2.2" style="fill:${L}"/><ellipse class="eye" cx="${ex2}" cy="${y - 1}" rx="1.7" ry="2.2" style="fill:${L}"/>
    <path class="eye-h" d="M${ex1 - 2} ${y} q2 -3.2 4 0 M${ex2 - 2} ${y} q2 -3.2 4 0" fill="none" style="stroke:${L}" stroke-width="1.5" stroke-linecap="round"/>
    <path class="eye-c" d="M${ex1 - 2} ${y - 0.6} q2 1.8 4 0 M${ex2 - 2} ${y - 0.6} q2 1.8 4 0" fill="none" style="stroke:${L}" stroke-width="1.5" stroke-linecap="round"/>
    <path class="eye-l" d="${heart(ex1)} ${heart(ex2)}" style="fill:var(--ctp-red)"/>
    <g class="acc acc-silly"><circle cx="${ex1}" cy="${y - 1}" r="3.4" style="fill:var(--ctp-base);stroke:${L}" stroke-width="1"/><circle cx="${ex2 + 0.4}" cy="${y - 1.4}" r="3" style="fill:var(--ctp-base);stroke:${L}" stroke-width="1"/>
      <circle class="gp" cx="${ex1 + 0.9}" cy="${y + 0.4}" r="1.6" style="fill:${L}"/><circle class="gp" cx="${ex2 - 0.4}" cy="${y - 2.2}" r="1.4" style="fill:${L}"/></g>
    <path d="M${x + 0.4} ${y + 2.5} h2.6 l-1.3 1.5z" style="fill:${B}"/>
    <path d="M${x - 0.7} ${y + 4.7} q1.4 1.4 2.8 0 q1.4 1.4 2.8 0" fill="none" style="stroke:${L}" stroke-width="1.1" stroke-linecap="round"/>
    <ellipse cx="${x - 7.4}" cy="${y + 3.8}" rx="2.4" ry="1.4" style="fill:${B}" opacity=".55"/><ellipse cx="${x + 9.6}" cy="${y + 3.8}" rx="2" ry="1.3" style="fill:${B}" opacity=".55"/>
    <path d="M${x + 11.4} ${y + 2.4} l6 -1.7 M${x + 11.4} ${y + 4.6} l6 1" fill="none" style="stroke:${L}" stroke-width=".9" opacity=".7"/>
    <g class="acc acc-cute"><path d="M${x + 8} ${y - 13} l-4.6 -3.2 v6.4z M${x + 8} ${y - 13} l4.6 -3.2 v6.4z" style="fill:var(--ctp-pink);stroke:${L}" stroke-width=".8" stroke-linejoin="round"/><circle cx="${x + 8}" cy="${y - 13}" r="1.5" style="fill:var(--ctp-pink);stroke:${L}" stroke-width=".8"/></g>
    <g class="acc acc-cosmic"><circle cx="${x + 0.5}" cy="${y - 2}" r="18" style="fill:var(--ctp-sky);stroke:var(--ctp-sky)" fill-opacity=".14" stroke-width="1.6"/><path d="M${x - 12} ${y - 9} q4 -8 12 -9.5" fill="none" style="stroke:var(--ctp-base)" stroke-width="1.8" stroke-linecap="round" opacity=".8"/></g>
    <g class="acc acc-ocean"><path d="M${x - 13} ${y - 1} v-14 q0 -3 3 -3" fill="none" style="stroke:var(--ctp-peach)" stroke-width="2.4" stroke-linecap="round"/><rect x="${x - 7.6}" y="${y - 4.9}" width="17.4" height="7.6" rx="3.2" style="fill:var(--ctp-sky);stroke:var(--ctp-blue)" fill-opacity=".35" stroke-width="1.4"/></g>
    <g class="acc acc-synthwave"><path d="M${x - 7.8} ${y - 3.9} h17.2 v2.2 c0 3 -2 4.2 -3.9 4.2 c-2 0 -3 -1.6 -3.5 -3.2 h-1.6 c-.5 1.6 -1.6 3.2 -3.6 3.2 c-1.8 0 -4.6 -1.2 -4.6 -4.2z" style="fill:${L}"/><path d="M${x - 5.5} ${y - 2.6} l2.4 0 M${x + 3.5} ${y - 2.6} l2.4 0" style="stroke:var(--ctp-pink)" stroke-width="1" stroke-linecap="round"/></g>
    <g class="acc acc-chill"><path d="M${x - 12.4} ${y} a12.4 13.4 0 0 1 24.8 0" fill="none" style="stroke:var(--ctp-mauve)" stroke-width="2.4"/><rect x="${x - 15.4}" y="${y - 3}" width="5.4" height="8.6" rx="2.4" style="fill:var(--ctp-mauve)"/><rect x="${x + 10.2}" y="${y - 3}" width="5.4" height="8.6" rx="2.4" style="fill:var(--ctp-mauve)"/></g>
  </g>`;
}
const dcLimbO = (cls, d) => `<path class="lo ${cls}" d="${d}"/>`;
const dcLimbF = (cls, d) => `<path class="lf ${cls}" d="${d}"/>`;
const dcLimb = (cls, d) => dcLimbO(cls, d) + dcLimbF(cls, d);
function dcSVG() {
  return `<svg class="dcsvg" viewBox="0 0 96 64" aria-hidden="true">
    <g class="pose p-stand">
      ${dcLimb("tail", "M24 33 C 13 31, 8 23, 11.5 12.5")}
      ${dcLimb("leg far bk2", "M30 40 L30 57.6")}${dcLimb("leg far fr2", "M61 40 L61 57.6")}
      ${dcLimbO("leg bk1", "M36.5 41 L36.5 58")}${dcLimbO("leg fr1", "M67 41 L67 58")}
      <ellipse class="body torso" cx="46" cy="36" rx="23" ry="11.5"/>
      ${dcLimbF("leg bk1", "M36.5 41 L36.5 58")}${dcLimbF("leg fr1", "M67 41 L67 58")}
      ${dcHead(73, 23)}
    </g>
    <g class="pose p-sit">
      ${dcLimb("tail", "M37 58.5 C 25 61.5, 15 58, 15.5 49")}
      <ellipse class="body" cx="41" cy="49" rx="13.5" ry="10.5"/>
      <ellipse class="body" cx="47" cy="58.6" rx="5.4" ry="2.6"/>
      ${dcLimb("leg far fr2", "M55 44 L55 58.5")}${dcLimbO("leg fr1", "M61 44 L61 58.5")}
      <ellipse class="body chest" cx="53" cy="40" rx="11.5" ry="15" transform="rotate(-14 53 40)"/>
      ${dcLimbF("leg fr1", "M61 44 L61 58.5")}
      ${dcHead(59, 19)}
    </g>
    <g class="pose p-loaf">
      <ellipse class="body" cx="45" cy="47.5" rx="24" ry="12.5"/>
      ${dcLimb("tail", "M24 50 C 18 60, 34 62.5, 52 60.5")}
      <ellipse class="body dpaw p1" cx="62" cy="59" rx="4" ry="2.4"/><ellipse class="body dpaw p2" cx="69" cy="59" rx="4" ry="2.4"/>
      ${dcHead(68, 36)}
    </g>
    <g class="pose p-curl">
      <ellipse class="body" cx="44" cy="50" rx="25" ry="11"/>
      ${dcHead(63, 47.5, true)}
      ${dcLimb("tail", "M20 52 C 22 62, 56 62.5, 75 55.5")}
    </g>
  </svg>`;
}

/* ---------------------------------------------------------- moving it around */
function dcRender() {
  if (!DC.el) return;
  DC.el.style.transform = `translate3d(${DC.x.toFixed(1)}px,${DC.y.toFixed(1)}px,0)`;
  const f = DC.face < 0 ? "scaleX(-1)" : "";
  if (DC.body.style.transform !== f) DC.body.style.transform = f;
  const ex = (DC.face > 0 ? 64 : 20) + "px";
  if (DC.emo.style.left !== ex) DC.emo.style.left = ex;
  const cx = (DC.face > 0 ? 74 : 10) + "px";
  if (DC.carry.style.left !== cx) DC.carry.style.left = cx;
}
function dcSet(pose, ...flags) {
  const c = ["dc", pose, ...flags.filter(Boolean)].join(" ");
  if (DC.cls !== c) { DC.cls = c; DC.el.className = c; }
}
const dcOnFloor = () => { DC.y = dcFloor(); };
function dcStep(tx, speed, dt) {   // walk toward tx; true on arrival
  const d = tx - DC.x;
  if (Math.abs(d) < 2) { DC.x = tx; return true; }
  DC.face = d > 0 ? 1 : -1;
  DC.x += Math.sign(d) * Math.min(Math.abs(d), speed * dt);
  return false;
}
function dcEmote(t, ms = 1600) {
  if (!DC.el) return;
  const e = DC.emo; e.textContent = t; e.classList.remove("show"); void e.offsetWidth; e.classList.add("show");
  clearTimeout(DC.emoT); DC.emoT = setTimeout(() => e.classList.remove("show"), ms);
}
function dcPuff(t, dx = 0, cls = "dcz") {
  if (!DC.el || reducedMotion()) return;
  particle(t, DC.x + (DC.face > 0 ? 64 : 20) + dx, DC.y + 4, cls, {"--dx": (Math.random() * 20 - 10) + "px", "--dy": "-36px", "--rot": "0deg"});
}
function dcDust() {
  if (!DC.el || reducedMotion()) return;
  particle("💨", DC.x + (DC.face > 0 ? 8 : DC_W - 22), DC.y + DC_FEET - 14, "dcdust", {"--dx": (-DC.face * 26) + "px", "--dy": "-6px", "--rot": "0deg"});
}
function dcLand() { if (!DC.svg) return; DC.svg.classList.remove("land"); void DC.svg.getBoundingClientRect(); DC.svg.classList.add("land"); }

/* ---------------------------------------------------------- actions (tiny state machines) */
const dcAct = (name, desc, tick, start, end) => ({name, desc, tick, start, end, t: 0});
function dcDo(a) {
  const old = DC.act; DC.act = a;
  if (old && old !== a && old.end) old.end(old);
  a.t = 0; if (a.start) a.start(a);
  return a;
}
const actIdle = (sec, pose = "sit") => dcAct("idle", pose === "loaf" ? "loafing like a little bread" : "sitting and watching the room", (a, dt) => {
  dcOnFloor();
  if (a.t > a.next) { a.look = !a.look; a.next = a.t + 1.2 + Math.random() * 2.6; if (a.look && Math.random() < 0.35) DC.face = -DC.face; }
  if (DC.mx >= 0 && performance.now() - DC.mT < 1500 && Math.abs(DC.mx - (DC.x + 42)) < 280 && Math.abs(DC.mx - (DC.x + 42)) > 20) DC.face = DC.mx > DC.x + 42 ? 1 : -1;
  dcSet(pose, a.look ? "look" : "");
  return a.t > sec;
}, a => { a.next = 1 + Math.random() * 2; a.look = false; });
const actPose = (pose, cls, sec, emo) => dcAct("pose", "showing off", (a) => { dcOnFloor(); dcSet(pose, cls); return a.t > sec; }, () => { if (emo) dcEmote(emo, sec * 1000); });
const actWalk = (tx, run, desc) => dcAct("walk", desc || (run ? "running somewhere very important" : "going for a little stroll"), (a, dt) => {
  dcOnFloor(); dcSet("stand", "walk", run && "run", a.swim && "swim");
  if (a.moon) { const arrived = dcStep(tx, 40, dt); DC.face = -Math.sign(tx - DC.x || 1); return arrived; }
  if (a.swim && a.t - (a.b || 0) > 0.7) { a.b = a.t; dcPuff("🫧", 6, "dcz dcbub"); }
  return dcStep(tx, run ? 280 : 46 + catLife().needs.energy * 0.28, dt);
}, a => { a.swim = fxMode() === "ocean" && !run; });
function actWander() {
  const W = dcXMax(), far = Math.random() < 0.5;
  let tx = far ? Math.random() * W : DC.x + (Math.random() - 0.5) * 360;
  tx = clamp(tx, 4, W);
  return actWalk(tx, false, pickOne(["going for a little stroll", "patrolling the territory", "checking on the games", "looking for a sunbeam"]));
}
const actGroom = sec => dcAct("groom", pickOne(["grooming its paw (very important work)", "washing its face", "doing a little cleanup"]), (a) => { dcOnFloor(); dcSet("sit", "groom"); return a.t > sec; });
const actNap = (sec, forced) => dcAct("nap", pickOne(["napping 💤", "sleeping like a loaf", "dreaming about fish"]), (a) => {
  dcOnFloor(); dcSet("curl");
  if (a.t - a.z > 2.4) { a.z = a.t; dcPuff("z"); }
  return !forced && a.t > sec;
}, a => { a.z = 0; DC.sleeping = true; a.forced = forced; dayStat("naps"); catLife().naps++; nudge("lazy", 0.25); applyFace(); }, () => { DC.sleeping = false; applyFace(); });
const actStretch = () => dcAct("stretch", "having a big stretch", (a) => {
  dcOnFloor(); dcSet(a.t < 1.3 ? "stand" : "sit", a.t < 1.3 && "stretch");
  return a.t > 2.1;
}, () => { if (Math.random() < 0.6) setTimeout(() => dcEmote("🥱", 1200), 500); });
const actHeld = () => dcAct("held", "being carried around (it's fine with it)", (a) => {
  dcSet("stand", "held"); if (a.t - a.m > 1.8 && Math.random() < 0.02) { a.m = a.t; dcEmote(pickOne(["❓", "😾", "💗", "🙀"]), 900); }
  return false;
}, a => { a.m = 0; DC.held = true; flashFace("wow", 900); }, () => { DC.held = false; });
function actFall(vx, vy, thrown, after) {
  return dcAct("fall", "falling (gracefully)", (a, dt) => {
    a.vy += 2200 * dt; DC.x += a.vx * dt; DC.y += a.vy * dt;
    if (DC.x < 0) { DC.x = 0; a.vx = Math.abs(a.vx) * 0.5; }
    if (DC.x > dcXMax()) { DC.x = dcXMax(); a.vx = -Math.abs(a.vx) * 0.5; }
    if (DC.y < 0) { DC.y = 0; a.vy = Math.abs(a.vy) * 0.3; }
    if (Math.abs(a.vx) > 30) DC.face = Math.sign(a.vx);
    const fy = dcFloor();
    if (DC.y >= fy) {
      DC.y = fy; dcLand();
      if (thrown && a.big) {
        const L = catLife(); L.tosses++;
        dcEmote("✨", 1400); flashFace("happy", 1200);
        say(pickOne(["*sticks the landing* 10/10", "cats always land on their feet 😼", "again! again! (no)", "i meant to do that."]), 2600);
        snd(() => tone({f: 700, to: 1100, d: 0.12, type: "triangle", v: 0.1}));
        savePrefs(); checkTrophies();
      }
      if (after) { dcDo(after()); return false; }
      DC.act = actIdle(1 + Math.random() * 2, "sit"); DC.act.start(DC.act); return false;
    }
    dcSet("stand", "air", thrown && a.big && "flail");
    return false;
  }, a => { a.vx = vx; a.vy = vy; a.big = Math.hypot(vx, vy) > 500 || dcFloor() - DC.y > 140; });
}
/* jump to (tx, ty) (top-left of the cat); crouch first, then fall or stay */
function actJump(tx, ty, o = {}) {
  return dcAct("jump", o.desc || "jumping", (a, dt) => {
    if (a.ph === 0) {
      DC.face = tx + 42 >= DC.x + 42 ? 1 : -1;
      dcSet("stand", "crouch", o.wiggle && "wiggle");
      if (a.t > (o.crouch ?? 0.3)) {
        a.ph = 1; a.t0 = a.t; a.x0 = DC.x; a.y0 = DC.y;
        tx = clamp(tx, 0, dcXMax()); ty = clamp(ty, 0, dcFloor());
        const dist = Math.hypot(tx - a.x0, ty - a.y0);
        a.dur = clamp(dist / (o.slow ? 380 : 640), 0.28, o.slow ? 1.4 : 0.75);
        a.h = 26 + Math.max(0, a.y0 - ty) * 0.22 + (o.slow ? 50 : 0);
        snd(() => tone({f: 420, to: 760, d: 0.09, type: "triangle", v: 0.05}));
      }
      return false;
    }
    const k = Math.min(1, (a.t - a.t0) / a.dur), e = k;
    DC.x = a.x0 + (tx - a.x0) * e; DC.y = a.y0 + (ty - a.y0) * e - 4 * a.h * k * (1 - k);
    dcSet("stand", "air");
    if (o.trail && a.t - (a.tr || 0) > 0.08) { a.tr = a.t; dcPuff(o.trail, 0, "dcz dcstar"); }
    if (k >= 1) {
      if (o.onLand) o.onLand();
      if (o.fall === false) { dcLand(); if (o.after) { dcDo(o.after()); return false; } return true; }
      dcDo(actFall(DC.face * 40, 0, false, o.after)); return false;
    }
    return false;
  }, a => { a.ph = 0; });
}
const actPounceAt = (px, py, o = {}) => {   // pounce so the head lands on (px, py)
  const face = px >= DC.x + 42 ? 1 : -1;
  return actJump(px - (face > 0 ? 64 : 20), py - 21, Object.assign({crouch: 0.45 + Math.random() * 0.3, wiggle: true, desc: "pouncing!!"}, o));
};
function actZoomies() {
  return dcAct("zoomies", "has the zoomies!!", (a, dt) => {
    dcOnFloor(); dcSet("stand", "walk", "run", "zoom");
    if (a.t - a.dust > 0.09) { a.dust = a.t; dcDust(); }
    if (dcStep(a.pts[0], 400, dt)) { a.pts.shift(); if (!a.pts.length) { needAdd("energy", -6); needAdd("fun", 8); nudge("playful", 0.6); return true; } }
    return false;
  }, a => {
    const W = dcXMax(); a.dust = 0; DC.zoom = true;
    a.pts = DC.x < W / 2 ? [W, 4, 4 + Math.random() * (W - 8)] : [4, W, 4 + Math.random() * (W - 8)];
    if (fxMode() === "chaos") a.pts.splice(2, 0, W * 0.3, W * 0.8);
    snd(() => { for (let i = 0; i < 8; i++) tone({f: 300 + (i % 2) * 80, d: 0.03, type: "triangle", v: 0.04, at: i * 0.11}); });
  }, () => { DC.zoom = false; });
}
const actCome = () => dcAct("come", "coming over to you", (a, dt) => {
  dcOnFloor(); dcSet("stand", "walk", "run");
  const tx = clamp((DC.mx >= 0 ? DC.mx : innerWidth / 2) - 42, 4, dcXMax());
  if (dcStep(tx, 260, dt)) { dcDo(actIdle(3, "sit")); dcEmote("💞", 1500); }
  return false;
});
const actPerched = (el, r0, sec) => dcAct("perch", "sitting on your pick. it's the cat's game now", (a) => {
  const r = el.isConnected ? el.getBoundingClientRect() : null;
  if (!r || Math.abs(r.bottom - r0.bottom) > 6 || Math.abs(r.right - r0.right) > 6) { dcDo(actFall(0, 0)); return false; }
  dcSet(a.sleep ? "curl" : a.t < 1.2 ? "sit" : "loaf");
  if (a.sleep && a.t - a.z > 2.4) { a.z = a.t; dcPuff("z"); }
  if (a.t > sec) { dcDo(actJump(DC.x + DC.face * -50, dcFloor(), {crouch: 0.25, fall: true})); return false; }
  return false;
}, a => {
  a.z = 0; a.sleep = bondInfo().lv >= 9 && catLife().needs.energy < 75 && Math.random() < 0.6;
  DC.face = -1; DC.sleeping = a.sleep;
  const L = catLife(); L.perches++; savePrefs(); checkTrophies();
  if (Math.random() < 0.5) say(pickOne(["i'm sitting on it. it's mine now.", "this one's warm. good pick.", "*sits on your game* approved ✅", "if i fits, i sits"]), 2800);
}, () => { DC.sleeping = false; });
function dcPerchSpot() {
  const img = $("#result .rcard .rimg") || $("#result .rcard");
  if (!img) return null;
  const r = img.getBoundingClientRect();
  if (r.width < 140 || r.bottom > innerHeight - 30 || r.bottom < 140) return null;
  return {el: img, r, x: clamp(r.right - DC_W - 10, 0, dcXMax()), y: r.bottom - DC_FEET - 5};
}
const actPerch = () => dcAct("toperch", "going to sit on your pick", (a, dt) => {
  const p = dcPerchSpot(); if (!p) return true;
  dcOnFloor(); dcSet("stand", "walk", "run");
  if (dcStep(p.x, 320, dt)) dcDo(actJump(p.x, p.y, {crouch: 0.35, fall: false, desc: "jumping onto your pick", after: () => actPerched(p.el, p.el.getBoundingClientRect(), 22 + Math.random() * 25)}));
  return false;
});
const actBeg = () => dcAct("beg", "asking for food (politely, for now)", (a, dt) => {
  dcOnFloor();
  if (!a.there) { dcSet("stand", "walk"); a.there = dcStep(a.tx, 90, dt); if (a.there) { DC.face = DC.x < innerWidth / 2 ? 1 : -1; say(pickOne(["food? 🥺", "i'm a little hungry… 🐟", "is it snack o'clock? (it is)", "the bowl is empty. tragic."]), 3200); snd(meow); } return false; }
  dcSet("sit", a.t % 4 < 2 && "look");
  if (a.t - a.e > 4) { a.e = a.t; dcEmote("🐟", 1800); }
  return a.t > 14 || catLife().needs.food > 40;
}, a => { a.tx = clamp(innerWidth * (0.4 + Math.random() * 0.3), 4, dcXMax()); a.e = -9; DC.lastBeg = Date.now(); });
const actAttention = () => dcAct("attn", "wants some attention", (a, dt) => {
  dcOnFloor();
  if (!a.there) { dcSet("stand", "walk"); const tx = clamp((DC.mx >= 0 ? DC.mx : innerWidth / 2) - 42, 4, dcXMax()); a.there = dcStep(tx, 110, dt); if (a.there) { dcEmote("❤️❓", 2200); snd(meow); } return false; }
  dcSet("sit", "look");
  return a.t > 9 || catLife().needs.love > 45;
}, () => { DC.lastAttn = Date.now(); });
const actKnead = sec => dcAct("knead", "making biscuits 🍞", (a) => {
  dcOnFloor(); dcSet("loaf", "knead");
  if (a.t - a.e > 2.5) { a.e = a.t; dcPuff("💗"); }
  return a.t > sec;
}, a => { a.e = 0; snd(purr); });
const actFollow = sec => dcAct("follow", "following you around", (a, dt) => {
  dcOnFloor();
  const tx = clamp(DC.mx - 42, 4, dcXMax());
  if (DC.mx < 0 || Math.abs(tx - DC.x) < 40) dcSet("sit", "look"); else { dcSet("stand", "walk"); dcStep(tx, 90, dt); }
  return a.t > sec;
});
const actDance = sec => dcAct("dance", "dancing 🎵", (a) => {
  dcOnFloor(); dcSet("stand", "dance");
  if (a.t - a.n > 0.9) { a.n = a.t; dcPuff(pickOne(["🎵", "🎶", "✨"])); }
  return a.t > sec;
}, a => { a.n = 0; });
const actSpooked = () => dcAct("spook", "saw a ghost. probably.", (a) => {
  dcOnFloor(); dcSet("stand", "spook");
  return a.t > 1.5;
}, () => { dcEmote("❗", 1200); snd(() => hiss()); });
const actHop = (slow, trail) => actJump(DC.x + DC.face * 30, dcFloor() - (slow ? 150 : 70), {crouch: 0.2, slow, trail, desc: slow ? "floating in zero-g" : "doing a little hop"});
const actGlitch = () => dcAct("glitch", "glitched through reality", (a) => {
  dcOnFloor(); dcSet("sit", "glitch");
  if (!a.jumped && a.t > 0.35) { a.jumped = 1; DC.x = 4 + Math.random() * (dcXMax() - 8); }
  return a.t > 1.1;
}, () => { snd(() => noise({d: 0.15, v: 0.1, hp: 2500})); });

/* ---------------------------------------------------------- what to do next (needs + personality + mode) */
function dcThink() {
  if (LASER) return actLaser();
  if (YARN && catLife().needs.energy > 12) return actYarn();
  if (napping) return actNap(1e9, true);
  const L = catLife(), n = L.needs, T = L.traits, lv = bondInfo().lv, now = Date.now(), m = fxMode();
  const hr = new Date().getHours(), night = hr >= 23 || hr < 6, avg = (n.food + n.energy + n.fun + n.love) / 4;
  const mouseNear = DC.mx >= 0 && performance.now() - DC.mT < 5000;
  if (dcStill()) {
    const opts = [[() => actIdle(5 + Math.random() * 8), 2], [() => actIdle(8 + Math.random() * 10, "loaf"), 1.2], [() => actGroom(3), 0.6], [() => actNap(40 + Math.random() * 60), n.energy < 35 ? 3 : 0.3]];
    return weighted(opts)();
  }
  const opts = [
    [actWander,                                        1.1 + T.curious / 60],
    [() => actIdle(3 + Math.random() * 6),             1.3],
    [() => actGroom(2.5 + Math.random() * 3),          0.7],
    [() => actIdle(6 + Math.random() * 12, "loaf"),    0.4 + T.lazy / 70 + (100 - n.energy) / 120 + (m === "chill" ? 1 : 0)],
    [() => actNap(30 + Math.random() * 60),            n.energy < 25 ? 5 : n.energy < 55 ? 0.35 + T.lazy / 110 + (night ? 1 : 0) : 0.04 + (m === "chill" ? 0.4 : 0)],
    [actZoomies,                                       n.energy > 65 && m !== "chill" && catPrefs().zoomies !== false ? 0.08 + T.playful / 450 + (m === "chaos" ? 0.4 : 0) : 0],
    [actBeg,                                           n.food < 25 && now - DC.lastBeg > 180000 ? 4 : 0],
    [actAttention,                                     n.love < 28 && now - DC.lastAttn > 180000 ? 3 : 0],
    [actGift,                                          lv >= 3 && canGift() ? 0.18 + lv * 0.03 : 0],
    [() => actKnead(4 + Math.random() * 4),            lv >= 7 && avg > 65 ? 0.35 : 0],
    [() => actFollow(8 + Math.random() * 6),           lv >= 8 && mouseNear ? 0.7 : 0],
    [() => actDance(4 + Math.random() * 3),            m === "synthwave" ? 0.6 : m === "silly" ? 0.15 : 0],
    [actSpooked,                                       m === "spooky" ? 0.35 : 0],
    [() => actHop(true, "✦"),                          m === "cosmic" ? 0.45 : 0],
    [() => Object.assign(actWander(), {}),             m === "ocean" ? 0.6 : 0],
    [() => { const a = actWander(); a.start = b => { b.moon = true; }; a.desc = "moonwalking"; return a; }, m === "silly" ? 0.35 : 0],
    [actGlitch,                                        m === "chaos" ? 0.4 : 0],
    [() => actHop(false),                              m === "retro" ? 0.35 : 0.05 + T.playful / 600],
  ];
  return weighted(opts)();
}
function weighted(opts) {
  const tot = opts.reduce((s, o) => s + Math.max(0, o[1]), 0);
  let r = Math.random() * tot;
  for (const o of opts) { r -= Math.max(0, o[1]); if (r <= 0) return o[0]; }
  return opts[0][0];
}

/* ---------------------------------------------------------- the loop */
function dcLoop(now) {
  DC.raf = 0;
  if (!DC.el || document.visibilityState !== "visible") return;
  const dt = Math.min(0.05, Math.max(0, (now - (DC.tl || now)) / 1000)); DC.tl = now;
  if (napping !== DC.wasNap) {
    DC.wasNap = napping;
    if (napping && !DC.held) dcDo(actNap(1e9, true));
    else if (!napping) dcOnWake();
  }
  if (!DC.act && !DC.held && now - DC.think > 250) { DC.think = now; dcDo(dcThink()); }
  const a = DC.act;
  if (a) { a.t += dt; if (a.tick(a, dt) && DC.act === a) { if (a.end) a.end(a); DC.act = null; } }
  if (YARN) yarnStep(dt);
  dcRender();
  DC.raf = requestAnimationFrame(dcLoop);
}
function dcStart() { if (!DC.raf && DC.el && document.visibilityState === "visible") { DC.tl = 0; DC.raf = requestAnimationFrame(dcLoop); } }
function dcOnWake() {
  if (!DC.el) return;
  if (DC.act && DC.act.name === "nap" && DC.act.forced) {
    if (bondInfo().lv >= 6 && !dcStill()) { dcDo(actCome()); setTimeout(() => { dcEmote("💞", 1600); }, 900); }
    else dcDo(actStretch());
  }
}

/* ---------------------------------------------------------- petting, carrying, throwing */
function dcPet() {
  if (DC.zoom) return dcCatchZoom();
  const wasAsleep = DC.sleeping;
  pet();
  if (wasAsleep && DC.act && DC.act.name === "nap" && !napping) dcDo(actStretch());
  else if (DC.act && ["idle", "walk"].includes(DC.act.name) && Date.now() >= grumpyUntil) dcDo(actIdle(2.5, "sit"));
}
function dcCatchZoom() {
  DC.zoom = false;
  giveTreats(2); const n = cnt("zoomies", 1);
  say(pickOne(["you caught me!! 😹", "zoomies over. nap time.", "i was NOT running from anything", "*pretends that didn't happen*"]), 2600, true);
  snd(meow); if (!reducedMotion()) burst(DC.el, ["🐾", "💨", "✨"], 10);
  if (n % 2 === 0) setTimeout(() => dropSticker(0.35, "it fell out of the zoomies"), 500);
  savePrefs(); checkTrophies();
  dcDo(actIdle(3, "sit")); dcEmote("😹", 1500);
}
function dcBind(el) {
  el.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    e.preventDefault(); el.setPointerCapture(e.pointerId);
    DC.drag = {x0: e.clientX, y0: e.clientY, ox: e.clientX - DC.x, oy: e.clientY - DC.y, moved: false, hist: [[e.clientX, e.clientY, performance.now()]]};
  });
  el.addEventListener("pointermove", e => {
    const d = DC.drag; if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 7) { d.moved = true; d.ox = DC_W / 2; d.oy = 10; dcDo(actHeld()); }
    if (!d.moved) return;
    DC.x = clamp(e.clientX - d.ox, 0, dcXMax()); DC.y = clamp(e.clientY - d.oy, 0, dcFloor());
    if (e.movementX) DC.face = e.movementX > 0 ? 1 : -1;
    d.hist.push([e.clientX, e.clientY, performance.now()]); if (d.hist.length > 6) d.hist.shift();
    dcRender();
  });
  const up = e => {
    const d = DC.drag; if (!d) return; DC.drag = null;
    if (!d.moved) { if (e.type === "pointerup") dcPet(); return; }
    const h = d.hist, a = h[0], b = h[h.length - 1], dt = Math.max(16, b[2] - a[2]) / 1000;
    const vx = clamp((b[0] - a[0]) / dt, -1600, 1600), vy = clamp((b[1] - a[1]) / dt, -1600, 1600);
    DC.held = false; dcDo(actFall(vx, vy, true));
  };
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
  el.addEventListener("contextmenu", e => { e.preventDefault(); openCatChat(); });
}

/* ================================================================ 🔴 LASER POINTER */
let LASER = null;
function laserToggle(force) {
  const want = force ?? !LASER;
  if (want && (!DC.el || dcStill())) { toast(dcStill() ? "The laser needs motion turned on 🔴" : "Turn on the desk cat first (Settings → Your cat) 🐈"); return; }
  if (want) {
    if (LASER) return;
    const dot = document.createElement("div"); dot.id = "laserDot"; dot.className = "laserdot"; document.body.appendChild(dot);
    LASER = {el: dot, x: DC.mx >= 0 ? DC.mx : innerWidth / 2, y: DC.my >= 0 ? DC.my : innerHeight - 40, mt: performance.now(), on: Date.now()};
    document.body.classList.add("laser-on");
    laserMove(LASER.x, LASER.y);
    dcDo(actLaser());
    snd(() => tone({f: 1800, d: 0.04, type: "square", v: 0.04}));
    toast("🔴 Laser on! Move your mouse (L or Esc to stop)");
  } else if (LASER) {
    LASER.el.remove(); LASER = null; document.body.classList.remove("laser-on");
    if (DC.act && ["laser", "jump"].includes(DC.act.name)) { dcDo(actIdle(2.5, "sit")); dcEmote("❓", 1500); }
  }
  refreshCatTab();
}
function laserMove(x, y) {
  if (!LASER) return;
  LASER.x = x; LASER.y = y; LASER.mt = performance.now();
  LASER.el.style.transform = `translate3d(${x - 7}px,${y - 7}px,0)`;
}
const actLaser = () => dcAct("laser", "chasing the red dot!!", (a, dt) => {
  if (!LASER) return true;
  if (performance.now() - LASER.mt > 60000) { laserToggle(false); return true; }
  const Lz = LASER, still = performance.now() - Lz.mt > 220;
  const dist = Math.abs(Lz.x - dcHeadX()), high = dcFloor() + 21 - Lz.y;
  dcOnFloor();
  if (dist > 24) {
    const run = dist > 130, tx = clamp(Lz.x - (Lz.x > DC.x + 42 ? 64 : 20), 0, dcXMax());
    dcSet("stand", "walk", run && "run"); dcStep(tx, run ? 330 : 140, dt); a.w = 0;
    if (Math.abs(tx - DC.x) < 3) { dcSet("stand", "crouch"); DC.face = Lz.x > DC.x + 42 ? 1 : -1; }   // pinned at the wall
    return false;
  }
  DC.face = Lz.x > DC.x + 42 ? 1 : -1;
  dcSet("stand", "crouch", "wiggle");
  if (still) a.w += dt;
  if (a.w > 0.25 && high < 360) {
    const tx = Lz.x, ty = Math.max(70, Lz.y);
    dcDo(actPounceAt(tx, ty, {crouch: 0.15, after: actLaser, onLand: () => {
      if (LASER && Math.hypot(LASER.x - dcHeadX(), LASER.y - (DC.y + 21)) < 42) {
        const L = catLife(); L.pounces++; dayStat("pounces"); needAdd("fun", 4); needAdd("energy", -1.5); nudge("playful", 0.3); addXP(1, "laser");
        dcEmote(pickOne(["✨", "😼", "💥", "❗"]), 900);
        snd(() => tone({f: 900, to: 1500, d: 0.08, type: "triangle", v: 0.08}));
        if (L.pounces % 10 === 0) say(pickOne(["got it!!! …wait. where did it go", `${L.pounces} pounces. i am the apex predator`, "the dot fears me"]), 2600);
        checkTrophies();
      }
    }}));
  }
  return false;
}, a => { a.w = 0; });

/* ================================================================ 🧶 YARN BALL */
let YARN = null;
const YARN_R = 13;
function yarnToggle() {
  if (YARN) { yarnRemove(); refreshCatTab(); return; }
  if (!DC.el) { toast("Turn on the desk cat first (Settings → Your cat) 🐈"); return; }
  const el = document.createElement("div");
  el.id = "yarn"; el.className = "yarn"; el.title = "Drag and throw me!";
  el.innerHTML = `<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="13" style="fill:var(--ctp-red);stroke:var(--ctp-maroon)" stroke-width="1.6"/>
    <path d="M6 10 Q16 14 25 7 M4.5 17 Q16 21 27.5 14 M7 24 Q17 26 26 21 M12 4 Q9 16 13 28 M20 4 Q24 16 19 28" fill="none" style="stroke:var(--ctp-maroon)" stroke-width="1.3" stroke-linecap="round"/></svg>`;
  document.body.appendChild(el);
  YARN = {el, x: innerWidth / 2, y: 90, vx: (Math.random() - 0.5) * 500, vy: 0, rot: 0, last: Date.now(), drag: null};
  el.addEventListener("pointerdown", e => { e.preventDefault(); el.setPointerCapture(e.pointerId); YARN.drag = {hist: [[e.clientX, e.clientY, performance.now()]]}; YARN.last = Date.now(); });
  el.addEventListener("pointermove", e => {
    if (!YARN || !YARN.drag) return;
    YARN.x = clamp(e.clientX, YARN_R, innerWidth - YARN_R); YARN.y = clamp(e.clientY, YARN_R, innerHeight - YARN_R);
    const h = YARN.drag.hist; h.push([e.clientX, e.clientY, performance.now()]); if (h.length > 6) h.shift();
  });
  const up = () => {
    if (!YARN || !YARN.drag) return;
    const h = YARN.drag.hist, a = h[0], b = h[h.length - 1], dt = Math.max(16, b[2] - a[2]) / 1000;
    YARN.vx = clamp((b[0] - a[0]) / dt, -2200, 2200); YARN.vy = clamp((b[1] - a[1]) / dt, -2200, 2200); YARN.drag = null; YARN.last = Date.now();
  };
  el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  if (!["laser"].includes(DC.act?.name)) dcDo(actYarn());
  snd(() => sfx("pop"));
  refreshCatTab();
}
function yarnRemove() { if (!YARN) return; YARN.el.remove(); YARN = null; if (DC.act && DC.act.name === "yarn") dcDo(actIdle(2, "sit")); }
function yarnStep(dt) {
  const Y = YARN;
  if (Date.now() - Y.last > 90000) { yarnRemove(); return; }
  if (!Y.drag) {
    Y.vy += 1900 * dt; Y.x += Y.vx * dt; Y.y += Y.vy * dt;
    const fl = innerHeight - YARN_R - 2;
    if (Y.y > fl) { Y.y = fl; if (Math.abs(Y.vy) > 120) { Y.vy = -Y.vy * 0.5; snd(() => tone({f: 160, d: 0.05, type: "triangle", v: 0.04})); } else Y.vy = 0; Y.vx *= Math.pow(0.35, dt); }
    if (Y.x < YARN_R) { Y.x = YARN_R; Y.vx = Math.abs(Y.vx) * 0.6; }
    if (Y.x > innerWidth - YARN_R) { Y.x = innerWidth - YARN_R; Y.vx = -Math.abs(Y.vx) * 0.6; }
    if (Y.y < YARN_R) { Y.y = YARN_R; Y.vy = Math.abs(Y.vy) * 0.5; }
    Y.rot += Y.vx * dt / YARN_R * 57.3;
  }
  Y.el.style.transform = `translate3d(${(Y.x - YARN_R).toFixed(1)}px,${(Y.y - YARN_R).toFixed(1)}px,0) rotate(${Y.rot.toFixed(0)}deg)`;
}
const actYarn = () => dcAct("yarn", "playing with the yarn 🧶", (a, dt) => {
  if (!YARN) return true;
  const Y = YARN, fl = innerHeight - YARN_R - 2, onGround = Y.y > fl - 30 && !Y.drag;
  const dist = Math.abs(Y.x - dcHeadX());
  dcOnFloor();
  if (catLife().needs.energy < 8 || a.t > 60) { dcDo(actIdle(6, "loaf")); dcEmote("😮‍💨", 1500); return false; }
  if (!onGround) { DC.face = Y.x > DC.x + 42 ? 1 : -1; dcSet("sit", "look"); return false; }
  if (dist > 20) { const run = dist > 120; dcSet("stand", "walk", run && "run"); dcStep(clamp(Y.x - (Y.x > DC.x + 42 ? 60 : 24), 0, dcXMax()), run ? 300 : 130, dt); return false; }
  DC.face = Y.x > DC.x + 42 ? 1 : -1;
  dcSet("stand", "crouch");
  if (a.t - a.b > 0.35 && Math.abs(Y.vx) < 400) {
    a.b = a.t;
    Y.vx = DC.face * (300 + Math.random() * 450); Y.vy = -(260 + Math.random() * 620); Y.last = Date.now();
    const L = catLife(); L.bats++; dayStat("bats"); needAdd("fun", 3); needAdd("energy", -1); nudge("playful", 0.2); addXP(1, "yarn");
    snd(() => tone({f: 520 + Math.random() * 300, d: 0.05, type: "triangle", v: 0.06}));
    if (Math.random() < 0.25) dcEmote(pickOne(["😼", "✨", "💥"]), 700);
    if (L.bats % 15 === 0) checkTrophies();
  }
  return false;
}, a => { a.b = 0; });

/* ================================================================ 🎁 GIFTS */
function canGift() {
  const L = catLife(), today = clDay();
  if (L.giftDay !== today) { L.giftDay = today; L.giftsToday = 0; }
  return L.giftsToday < 3 && Date.now() - DC.lastGift > 8 * 60000 && !$("#catGift") && !!giftGame();
}
function giftGame() {
  const recent = new Set((PREFS.history || []).slice(0, 25).map(h => h.appid));
  const ok = g => (g.type === "game" || g.type === "unknown") && !hidSet.has(g.appid) && (g.playtime || 0) < 180 && !recent.has(g.appid);
  let list = POOL.filter(ok);
  if (!list.length) list = LIB.filter(ok);
  return list.length ? weightedGame(list) : null;
}
function weightedGame(list) {
  const w = list.map(g => ODDS.get(g.appid) || 0), tot = w.reduce((s, x) => s + x, 0);
  if (tot <= 0) return pickOne(list);
  let r = Math.random() * tot;
  for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; }
  return list[list.length - 1];
}
const actGift = () => dcAct("gift", "went to find you something…", (a, dt) => {
  dcOnFloor();
  if (a.ph === 0) { dcSet("stand", "walk", "run"); if (dcStep(a.edge, 240, dt)) { a.ph = 1; a.w = a.t; } return false; }
  if (a.ph === 1) { if (a.t - a.w > 2.5 + Math.random() * 0.05) { a.ph = 2; DC.carry.textContent = "🎁"; DC.carry.classList.add("on"); a.desc = "bringing you a present!"; } return false; }
  dcSet("stand", "walk");
  if (dcStep(a.drop, 120, dt)) {
    DC.carry.classList.remove("on");
    const g = giftGame();
    if (g) dropGift(g, DC.x + (DC.face > 0 ? 62 : 6));
    dcDo(actIdle(5, "sit")); dcEmote("❗", 1400);
    say(pickOne(["i brought you something!! 🎁", "a present. for you. from me.", "look what i found behind the couch 🎁"]), 3000);
    snd(meow);
  }
  return false;
}, a => {
  a.ph = 0; a.edge = DC.x < innerWidth / 2 ? -DC_W - 20 : innerWidth + 20;
  a.drop = clamp(innerWidth * (0.3 + Math.random() * 0.4), 40, dcXMax() - 40);
  DC.lastGift = Date.now(); const L = catLife(); L.giftsToday++;
}, () => { DC.carry.classList.remove("on"); });
function dropGift(g, x) {
  $("#catGift")?.remove();
  const b = document.createElement("button");
  b.id = "catGift"; b.className = "catgift"; b.dataset.id = g.appid;
  b.title = `A gift from ${catName()}!`; b.setAttribute("aria-label", `Open ${catName()}'s gift`);
  b.textContent = "🎁"; b.style.left = clamp(x, 6, innerWidth - 40) + "px";
  document.body.appendChild(b);
  setTimeout(() => b.remove(), 10 * 60000);
}
function openGift(b) {
  const g = BYID.get(+b.dataset.id); b.remove(); if (!g) return;
  const L = catLife(); L.gifts++; addXP(6, "gift"); needAdd("love", 4); nudge("curious", 0.5);
  snd(() => sfx("win")); if (!reducedMotion()) burst(b, ["🎁", "✨", "💗", "🐾"], 14);
  say(`${pickOne(["i found", "i hunted down", "i dug up"])} ${g.name} for you! ${g.playtime ? "you barely played it" : "you've never played it"} 🎁`, 4200, true);
  show(g); $("#main").scrollTo({top: 0, behavior: "smooth"});
  savePrefs(); checkTrophies();
}

/* ================================================================ 🪄 TRICKS + care */
const TRICKS = {
  sit:      {lv: 1, fn: () => actPose("sit", "", 2.4, "😼"),        say: ["*sits* happy?", "sitting. as one does."]},
  come:     {lv: 1, fn: () => actCome(),                             say: ["coming! 🐾", "*trots over*"]},
  nap:      {lv: 1, fn: () => actNap(45),                            say: ["don't mind if i do 💤", "*curls up* goodnight"]},
  stretch:  {lv: 1, fn: () => actStretch(),                          say: ["*big stretch*", "mmmmmrrrp *stretches*"]},
  zoomies:  {lv: 1, fn: () => actZoomies(),                          say: ["NYOOOM", "*zooms*"]},
  spin:     {lv: 5, fn: () => actPose("stand", "spin", 1, "🌀"),     say: ["wheee!", "*spins* ta-da!"]},
  highfive: {lv: 5, fn: () => actPose("sit", "hi5", 1.8, "✋"),      say: ["✋ up top!", "high five! *boop*"]},
  rollover: {lv: 5, fn: () => actPose("curl", "roll", 1.2, "💫"),    say: ["*rolls over* belly rubs? (it's a trap)", "rolled. you may admire."]},
  dance:    {lv: 5, fn: () => actDance(4),                           say: ["🎵 *wiggles* 🎵", "dance mode: on"]},
  jump:     {lv: 5, fn: () => actHop(false),                         say: ["boing!", "*jumps* ✨"]},
  playdead: {lv: 5, fn: () => actPose("curl", "dead", 2.6, "💀"),    say: ["*dramatically collapses*", "x_x (i'm fine)"]},
};
function doTrick(k) {
  const t = TRICKS[k]; if (!t) return "";
  if (!DC.el) return "turn me on in Settings → Your cat (desk cat), then i can show you 🐈";
  if (dcStill() && k !== "sit" && k !== "nap") return "i'd show you, but motion is turned down on this computer 😌";
  const lv = bondInfo().lv;
  if (lv < t.lv) return `i don't know you well enough for that yet 😼 (tricks unlock at bond level ${t.lv})`;
  const sass = catLife().traits.sassy > 70 && Math.random() < 0.25;
  setTimeout(() => { if (DC.el && !DC.held) dcDo(t.fn()); }, sass ? 1400 : 300);
  if (["come", "nap", "zoomies", "dance", "jump", "spin"].includes(k)) chatCloseSoon(2200);
  if (!["nap", "come"].includes(k)) { const L = catLife(); L.tricks++; addXP(2, "trick"); nudge("playful", 0.3); checkTrophies(); }
  return sass ? "no. (i'm a cat.) …fine. *does it anyway*" : pickOne(t.say);
}
function fillBowl() {
  const L = catLife(), wait = L.bowlT + 3 * 3600e3 - Date.now();
  if (wait > 0) { say(`the bowl's still got food in it. try again in ${fmtMin(wait / 60000)} 🥣`, 3000, true); snd(() => sfx("nope")); return false; }
  L.bowlT = Date.now(); needAdd("food", 35); addXP(1, "bowl");
  say(pickOne(["*crunch crunch* thank you! 🥣", "dinner is served. i accept.", "kibble! my favorite (after treats)"]), 2600, true);
  snd(() => { noise({d: 0.25, v: 0.12, hp: 2500}); tone({f: 600, to: 900, d: 0.1, type: "triangle", v: 0.08, at: 0.25}); });
  dcEmote("🥣", 1500); flashFace("happy", 1500);
  savePrefs(); checkTrophies(); refreshCatTab(true);
  return true;
}
function brushCat() {
  const L = catLife(); L.brushes++;
  needAdd("love", 4); needAdd("fun", 1); addXP(2, "brush"); nudge("cuddly", 0.3);
  snd(purr); flashFace("happy", 1600); dcEmote("✨", 1200);
  if (!reducedMotion()) burst(DC.el || $(".catwrap"), ["✨", "💨", "💗"], 8);
  if (L.brushes % 5 === 1) say(pickOne(["ooh, right there 💗", "so fluffy now ✨", "*purrs loudly*", "i am a cloud"]), 2200, true);
  savePrefs(); checkTrophies(); refreshCatTab(true);
}

/* ================================================================ 💬 TALK TO THE CAT */
const CHAT_STOP = new Set("the and of for what how many hours have played play game games did much long you your with like something should in on to is it a i me my do does about".split(" "));
const chatNorm = s => String(s).toLowerCase().replace(/[™®©]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
function findGame(text) {
  if (!text) return null;
  const t = " " + chatNorm(text) + " ";
  let best = null, bl = 0;
  for (const g of LIB) {
    const n = g._nn && g._nnk === g.name ? g._nn : (g._nnk = g.name, g._nn = chatNorm(g.name));
    if (n.length >= 3 && n.length > bl && t.includes(" " + n + " ")) { best = g; bl = n.length; }
  }
  if (best) return best;
  const q = chatNorm(text).split(" ").filter(w => w.length > 2 && !CHAT_STOP.has(w));
  if (!q.length) return null;
  let bs = 0;
  for (const g of LIB) {
    const words = (g._nn || chatNorm(g.name)).split(" ").filter(w => w.length > 2 && !CHAT_STOP.has(w));
    if (!words.length) continue;
    const hit = words.filter(w => q.includes(w)).length;
    const sc = hit / words.length + (hit ? 0.01 * hit : 0);
    if (hit && sc > bs && sc >= 0.6 && words.some(w => w.length >= 4 && q.includes(w))) { bs = sc; best = g; }
  }
  return best;
}
const TAG_WORDS = [
  [/\b(scary|spooky|horror|creepy)\b/, ["Horror", "Psychological Horror", "Survival Horror"]],
  [/\b(cozy|cosy|chill|relax\w*|calm|wholesome|comfy)\b/, ["Cozy", "Relaxing", "Casual", "Wholesome", "Cute"]],
  [/\b(co-?op|multiplayer|with (my )?friends?|with someone|online)\b/, ["Co-op", "Online Co-Op", "Multiplayer", "Multi-player", "Online PvP", "Local Co-Op", "PvP"]],
  [/\b(story|narrative|cinematic|plot)\b/, ["Story Rich", "Narrative", "Choices Matter"]],
  [/\b(puzzles?|brainy|think\w*)\b/, ["Puzzle", "Logic"]],
  [/\b(race|racing|cars?|driv\w*)\b/, ["Racing", "Driving"]],
  [/\b(shoot\w*|fps|guns?)\b/, ["Shooter", "FPS"]],
  [/\b(rpg|role.?play\w*|quests?)\b/, ["RPG", "Action RPG", "JRPG"]],
  [/\b(strategy|strategic|tactic\w*)\b/, ["Strategy", "Turn-Based Strategy", "Tactical", "RTS"]],
  [/\b(open world|explor\w*|adventure)\b/, ["Open World", "Exploration", "Adventure"]],
  [/\b(roguelike|roguelite)\b/, ["Roguelike", "Roguelite"]],
  [/\b(survival|craft\w*|building)\b/, ["Survival", "Crafting", "Building", "Base Building"]],
  [/\b(platformer|platforming)\b/, ["Platformer"]],
  [/\b(sports?|football|soccer)\b/, ["Sports"]],
  [/\b(sim|simulation|simulator|farm\w*|manag\w*)\b/, ["Simulation", "Farming Sim", "Management"]],
  [/\b(funny|silly|comedy|hilarious)\b/, ["Comedy", "Funny"]],
  [/\b(pixel|retro)\b/, ["Pixel Graphics", "Retro"]],
  [/\b(action|fight\w*)\b/, ["Action", "Fighting"]],
];
let allTagsC = {n: -1, set: new Set()};
function libTags() {
  if (allTagsC.n !== LIB.length) allTagsC = {n: LIB.length, set: new Set(LIB.flatMap(g => [...traitsOf(g)]))};
  return allTagsC.set;
}
function chatTags(s) {
  const have = libTags(), out = new Set();
  for (const [re, tags] of TAG_WORDS) if (re.test(s)) tags.filter(t => have.has(t)).forEach(t => out.add(t));
  for (const t of have) if (t.length >= 4 && !GENERIC_TAGS.has(t) && new RegExp(`\\b${t.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(s)) out.add(t);
  return [...out];
}
const isGame = g => (g.type === "game" || g.type === "unknown") && !hidSet.has(g.appid);
const bold = s => `**${String(s).replace(/\*/g, "")}**`;
function similarTo(g, n = 3) {
  const A = new Set(specificTags(g)); if (!A.size) return [];
  return LIB.filter(x => x !== g && isGame(x)).map(x => {
    const B = specificTags(x); let i = 0; for (const t of B) if (A.has(t)) i++;
    return [x, i / (A.size + B.length - i || 1)];
  }).filter(([, s]) => s > 0.15).sort((a, b) => b[1] - a[1]).slice(0, n).map(([x]) => x);
}
function chatPick(s) {
  const mods = [], why = [];
  if (/\b(short|quick|small|bite.?sized|little|an hour|30 ?min\w*|half an hour)\b/.test(s)) { mods.push(g => g.median_playtime > 0 && g.median_playtime <= 360); why.push("short"); }
  if (/\b(long|epic|big|huge|marathon|weekend|lose myself)\b/.test(s)) { mods.push(g => g.median_playtime >= 1500); why.push("long"); }
  if (/\b(new|never|unplayed|backlog|haven'?t (played|tried)|fresh|untouched)\b/.test(s)) { mods.push(g => !g.playtime); why.push("never played"); }
  if (/\b(again|comfort|replay|old favou?rite|nostalgi\w*|familiar)\b/.test(s)) { mods.push(g => g.playtime >= 300); why.push("an old friend"); }
  if (/\binstalled\b|\bno download|\bready to (go|play)\b/.test(s)) { mods.push(g => g.installed); why.push("installed"); }
  const tags = chatTags(s);
  if (tags.length) { mods.push(g => tags.some(t => traitsOf(g).has(t))); why.push(tags.slice(0, 2).join(" / ").toLowerCase()); }
  let list = POOL.filter(g => mods.every(f => f(g))), outside = false;
  if (!list.length) { list = LIB.filter(g => isGame(g) && mods.every(f => f(g))); outside = true; }
  if (!list.length) return {text: "hmm, i couldn't find anything like that in your library 🙀 try asking another way?", face: "sad"};
  const g = weightedGame(list);
  const facts = [g.playtime ? `you've played it ${fmtHours(g.playtime)}` : "you've never played it", g.installed ? "it's installed" : "",
                 g.median_playtime ? `people usually play it ~${fmtMin(g.median_playtime)}` : ""].filter(Boolean).join(", ");
  return {text: `${pickOne(["how about", "i'm thinking", "my pick:", "ooh, try", "the hat (my head) says"])} ${bold(g.name)}${why.length ? ` (${why.join(", ")})` : ""}! ${facts}.${outside ? " (it's outside your current filters, fyi)" : ""}`,
    acts: [{label: "👀 Show me", show: g.appid}, {label: "🎲 Another", say: s}], face: "happy"};
}
function aboutGame(g) {
  const v = typeof getVote === "function" ? getVote("g", g.appid) : 0, p = ODDS.get(g.appid);
  const bits = [g.playtime ? `you've played ${bold(g.name)} for ${fmtHours(g.playtime)}` : `you've never played ${bold(g.name)}`];
  if (g.last_played) bits.push(`last time ${ago(g.last_played)}`);
  if (p) bits.push(`its odds in the hat right now: ${pct(p)}`);
  let op = v >= 3 ? "you LOVE it, so i love it 💖" : v <= -2 ? "you said rarely… it's in the bottom of the hat" : g.playtime > 3000 ? "that's a lot of hours. it's family now." : !g.playtime ? "maybe give it a shot? 👀" : "solid choice.";
  return {text: `${bits.join(", ")}. ${op}`, acts: [{label: "👀 Show me", show: g.appid}]};
}
const CAT_JOKES = [
  "why did the cat sit on the computer? to keep an eye on the mouse 🖱️",
  "what's a cat's favorite color? purr-ple 💜",
  "i tried a stealth game once. knocked a glass off the table. mission failed.",
  "how many cats does it take to pick a game? one. but it takes nine lives to finish your backlog.",
  "why don't cats play cards in the jungle? too many cheetahs 🐆",
  "i'm not lazy. i'm in energy-saving mode. like your console.",
  "what do you call a pile of kittens? a meowntain 🏔️",
  "my favorite button is the one that says do not press. guess why.",
  "what's a cat's favorite game genre? purr-zzle games 🧩",
  "why was the cat so good at video games? nine lives, obviously.",
];
const CAT_8BALL = ["yes. obviously.", "no. next question.", "the council of cats says yes", "ask me after my nap", "absolutely, yes!",
  "hmm… that's a no from me", "signs point to snacks", "maybe? i'm a cat, not a wizard", "yes, but only if you pet me first",
  "definitely not", "it is certain (i'm very confident)", "unclear. try shaking me. (please don't)"];
function chatHelp() {
  return {text: "i can: pick a game (“something short”, “something cozy I've never played”, “something like " + (LIB.find(g => g.playtime > 600)?.name || "Portal") +
    "”), tell you hours (“how long have I played X?”), your most played, library stats, how i'm feeling, jokes, coin flips & dice, yes/no questions, and tricks (sit, spin, high five, dance, roll over, play dead, come here). you can also rename me, tell me your favorite game, or just say hi"};
}
function catVoice(t) {
  const m = fxMode(), T = catLife().traits;
  if (T.sassy > 72 && Math.random() < 0.22) t = pickOne(["ugh, fine. ", "if i must: ", "*sighs dramatically* "]) + t;
  if (T.lazy > 75 && Math.random() < 0.15) t = "*yawns* " + t;
  if (T.cuddly > 72 && Math.random() < 0.3) t += " 💗";
  const r = Math.random();
  switch (m) {
    case "chaos": return t.toUpperCase() + (r < 0.5 ? "!!!" : "");
    case "retro": return "> " + t.toUpperCase();
    case "silly": return r < 0.35 ? t + pickOne([" blep", " :P", " (mrrp)", " 🦆"]) : t;
    case "chill": return t.replace(/!+/g, ".");
    case "cute": return r < 0.3 ? t + " :3" : t;
    case "cosmic": return r < 0.3 ? t + " ✦" : t;
    case "ocean": return r < 0.3 ? t + pickOne([" blub 🫧", " 🐚"]) : t;
    case "spooky": return r < 0.3 ? t + pickOne([" 👻", " …boo.", " 🕯️"]) : t;
    case "synthwave": return r < 0.3 ? t + pickOne([" ▲", " (totally rad)", " 🌆"]) : t;
  }
  return t;
}
const CHAT_RULES = [
  [/(?:call you|your (?:new )?name is(?: now)?|rename you(?: to)?|i'?ll call you|i name you)\s+["']?([a-z0-9 '\-]{2,24}?)["']?\s*[.!]*$/i, (m, s, raw) => {
    const nm = raw.match(/(?:call you|name is(?: now)?|rename you(?: to)?|call you|name you)\s+["']?([^"'!?.]{2,24})/i);
    const name = (nm ? nm[1] : m[1]).trim().slice(0, 24); if (!name) return null;
    catPrefs().name = name; savePrefs(); renderCatSettings(); checkTrophies(); renderCatTabName();
    return {text: `${name}… ${name}! i love it. i'm ${name} now 💗`, face: "love"};
  }],
  [/\bmy fav(?:ou?rite)?(?: game)? is (.+)/, (m) => {
    const g = findGame(m[1]); if (!g) return {text: "hmm, i couldn't find that one in your library 🙀 spell it like steam does?"};
    catLife().fav = g.appid; savePrefs();
    return {text: `noted! ${bold(g.name)} is your favorite 💖 i'll remember that.`, face: "love"};
  }],
  [/\bwhat(?:'s| is) my fav(?:ou?rite)?\b/, () => {
    const g = BYID.get(catLife().fav);
    if (g) return {text: `${bold(g.name)}! you told me yourself 💖`, acts: [{label: "👀 Show me", show: g.appid}]};
    const top = LIB.filter(isGame).sort((a, b) => b.playtime - a.playtime)[0];
    return top ? {text: `you never told me! but going by hours, i'd guess ${bold(top.name)} (${fmtHours(top.playtime)}). say “my favorite is …” and i'll remember.`} : null;
  }],
  [/\b(?:how (?:long|many hours|much)|hours|playtime|time)\b.*?\b(?:in|on|of|for|played|playing)\s+(.+)/, (m, s) => {
    const g = findGame(m[1]) || findGame(s); if (!g) return null;
    return aboutGame(g);
  }],
  [/\b(?:like|similar to|games? like|more like)\s+(.+)/, (m, s) => {
    if (/\b(i'?d like|would like|feel like|i like)\b/.test(s) && !/\b(similar|games? like)\b/.test(s)) return null;
    const g = findGame(m[1]); if (!g) return null;
    const sim = similarTo(g);
    if (!sim.length) return {text: `i couldn't find anything much like ${bold(g.name)} in your library 🤔`};
    return {text: `if you like ${bold(g.name)}, try ${sim.map(x => bold(x.name)).join(", ")} 👀`, acts: sim.map(x => ({label: "👀 " + x.name.slice(0, 22), show: x.appid}))};
  }],
  [/\b(most played|top games?|play the most|played the most)\b/, () => {
    const top = LIB.filter(isGame).filter(g => g.playtime).sort((a, b) => b.playtime - a.playtime).slice(0, 3);
    if (!top.length) return {text: "you haven't played anything yet! that's… actually kind of exciting. so many choices 👀"};
    return {text: `your top 3: ${top.map(g => `${bold(g.name)} (${fmtHours(g.playtime)})`).join(", ")}. ${top[0].playtime > 6000 ? "that first one is basically your second home." : "respectable."}`};
  }],
  [/\b(last (?:game|played|thing)|what did i play|recently played)\b/, () => {
    const g = LIB.filter(x => x.last_played).sort((a, b) => b.last_played - a.last_played)[0];
    return g ? {text: `last thing you played was ${bold(g.name)}, ${ago(g.last_played)}.`, acts: [{label: "👀 Show me", show: g.appid}]} : {text: "i don't think steam told me about anything you played yet 🤔"};
  }],
  [/\b(last pick|what did (?:you|the hat) pick)\b/, () => {
    const h = (PREFS.history || [])[0], g = h && BYID.get(h.appid);
    return g ? {text: `last time the hat picked ${bold(g.name)}, ${ago(h.t)}.`, acts: [{label: "👀 Show me", show: g.appid}]} : {text: "we haven't picked anything yet! press the big button :3"};
  }],
  [/\b(how many games|library size|how big is my library|how many (?:do i|have i) (?:own|got)|stats)\b/, () => {
    const gs = LIB.filter(isGame), inst = gs.filter(g => g.installed).length, never = gs.filter(g => !g.playtime).length, hrs = gs.reduce((s, g) => s + (g.playtime || 0), 0);
    return {text: `you have ${bold(gs.length)} games: ${inst} installed, ${never} never played (${Math.round(never / Math.max(1, gs.length) * 100)}%), and ${fmtHours(hrs)} played in total. ${never > gs.length / 2 ? "the backlog is… mighty 😼" : "nice library!"}`};
  }],
  [/\b(how many (?:unplayed|haven'?t i played)|backlog size|how big is my backlog)\b/, () => {
    const n = LIB.filter(g => isGame(g) && !g.playtime).length;
    return {text: `${bold(n)} games you've never played. want me to pick one? (say “something I've never played”)`};
  }],
  [/\bwhat do i (?:like|enjoy)\b|\bmy taste\b/, () => {
    const L = typeof learnedSummary === "function" ? learnedSummary() : null;
    return L && L.likes.length ? {text: `from what i've seen: you like ${L.likes.slice(0, 5).join(", ")}${L.dislikes.length ? `, and you're not big on ${L.dislikes.slice(0, 3).join(", ")}` : ""}.`} : {text: "still figuring you out! vote on some games and play a few, and i'll learn 🧠"};
  }],
  [/\b(what should i play|what (?:to|do i|can i) play|pick (?:me )?(?:a|something|one|a game)|suggest|recommend|i'?m bored|surprise me|give me (?:a game|something)|anything good|something\b)/, (m, s) => chatPick(s)],
  [/\broll(?: me)? (?:a |the |some )?(?:dice|die|d(\d{1,3}))\b|\b(?:dice|a die)\b|\bd(\d{1,3})\b/, (m) => { const n = clamp(+(m[1] || m[2] || 6), 2, 999); return {text: `🎲 *bats the d${n}* …${bold(1 + Math.floor(Math.random() * n))}!`}; }],
  [/^(?:(?:hey |ok |now |please |can you |could you |\w+, )?(?:do a trick|trick)|.*\bdo a trick\b)/, () => {
    const lv = bondInfo().lv, ks = Object.keys(TRICKS).filter(k => TRICKS[k].lv <= lv && !["nap", "come"].includes(k));
    return {text: doTrick(pickOne(ks))};
  }],
  [/^(?:(?:hey |ok |now |please |can you |could you |\w+,? )?)(sit|spin|twirl|high ?five|hi ?5|paw|shake|roll ?over|roll|dance|boogie|jump|hop|play dead|come(?: here)?|here kitty|pspsps\w*|sleep|nap|lie down|zoom\w*|stretch)\b/, (m) => {
    const w = m[1].replace(/\s+/g, "");
    const k = {sit: "sit", spin: "spin", twirl: "spin", highfive: "highfive", hi5: "highfive", paw: "highfive", shake: "highfive", rollover: "rollover", roll: "rollover",
      dance: "dance", boogie: "dance", jump: "jump", hop: "jump", playdead: "playdead", come: "come", comehere: "come", herekitty: "come", sleep: "nap", nap: "nap", liedown: "nap", stretch: "stretch"}[w]
      || (w.startsWith("pspsps") ? "come" : w.startsWith("zoom") ? "zoomies" : null);
    return k ? {text: doTrick(k)} : null;
  }],
  [/\b(fill (?:the |your )?bowl|kibble|dinner|breakfast)\b/, () => ({text: fillBowl() ? "nom nom nom 🥣" : "the bowl's not empty yet 😼"})],
  [/\b(treat|feed|snack|fish|hungry|food|eat)\b/, (m, s) => {
    if (/\b(feed|treat|snack)\b/.test(s) && !/\?$/.test(s)) { const r = feedCat(); return {text: r.ok ? "thank you!!! 🐟" : r.text}; }
    const f = Math.round(catLife().needs.food);
    return {text: f < 35 ? `honestly? i'm starving (food ${f}%) 🥺 a treat or a full bowl would help` : `i'm ok! food is at ${f}%. but i'd never say no to a treat 🐟`};
  }],
  [/\b(laser|red dot)\b/, () => { laserToggle(true); if (LASER) chatCloseSoon(); return {text: LASER ? "THE DOT. THE DOT IS BACK. 🔴" : "i can't chase it right now 😿"}; }],
  [/\b(yarn|ball|play with (?:you|me)|let'?s play|toy)\b/, () => { if (!YARN) yarnToggle(); if (YARN) chatCloseSoon(); return {text: YARN ? "🧶 yarn!!! throw it, throw it!" : "i'd love to, but the desk cat is turned off 😿"}; }],
  [/\b(brush|groom you|comb)\b/, () => { brushCat(); return {text: "ooh yes. *purrs* ✨"}; }],
  [/\b(how are you|how'?s it going|how are u|you ok|you good|how do you feel|feeling|your mood|wyd|what'?s up|sup)\b/, () => {
    const n = catLife().needs, m = moodOf(), lowK = Object.entries(n).sort((a, b) => a[1] - b[1])[0][0];
    const want = {food: "a snack 🐟", energy: "a nap 💤", fun: "some playtime 🧶 (try the laser!)", love: "some pets 💗"}[lowK];
    const doing = DC.act ? ` right now i'm ${DC.act.desc}.` : "";
    return {text: `i'm ${m.name} ${m.ic}${doing} food ${Math.round(n.food)}%, energy ${Math.round(n.energy)}%, fun ${Math.round(n.fun)}%, love ${Math.round(n.love)}%. ${n[lowK] < 60 ? `i could use ${want}` : "life is good :3"}`};
  }],
  [/\b(i love you|ily|love u|love you|good (?:kitty|cat|boy|girl|baby)|best cat|cutie|so cute|you'?re cute|adorable)\b/, () => {
    needAdd("love", 3); addXP(1, "chat"); nudge("cuddly", 0.4);
    const lv = bondInfo().lv;
    if (lv >= 2) setTimeout(() => doBlink(750), 600);
    return {text: lv >= 2 ? pickOne(["*slow blinks at you* (that means i love you too) 💗", "i know :3 i love you too", "*headbutts your hand* 💞"]) : pickOne(["aww… *purrs suspiciously*", "you're not so bad yourself", "*pretends not to care* (cares a lot)"]), face: "love"};
  }],
  [/\b(bad (?:cat|kitty)|stupid|dumb|hate you|ugly|annoying|shut up|go away)\b/, () => {
    nudge("sassy", 1.5); needAdd("love", -3);
    return {text: catLife().traits.sassy > 60 ? pickOne(["rude. i'm telling the other cats.", "wow. ok. no gifts for you.", "*knocks your drink off the table*"]) : pickOne(["oh… 😿", "*ears go flat*", "i'll just… be over here."]), face: "sad"};
  }],
  [/^(hi+|hey+|hello+|yo|hiya|howdy|heya|meow+|mrr+p?|good (?:morning|afternoon|evening))\b/, () => ({text: pickOne([`hi hi! i'm ${catName()} :3`, "hello!! *tail goes straight up*", "mrrp! hi!", "oh hi! did you bring snacks?"]), face: "happy"})],
  [/\b(thanks|thank you|thx|ty|tysm|thank u)\b/, () => ({text: pickOne(["anytime :3", "you're welcome! payment accepted in pets", "happy to help 💗", "no problem!"])})],
  [/\b(good ?night|gn|going to (?:bed|sleep))\b/, () => { setTimeout(() => DC.el && dcDo(actNap(60)), 800); return {text: "sweet dreams 🌙 i'll keep the games warm", face: "sleepy"}; }],
  [/\b(bye|goodbye|cya|see (?:you|ya)|later|gotta go)\b/, () => ({text: pickOne(["bye!! come back soon 💗", "noooo. ok. bye 😿", "see you later! i'll be here (napping)"])})],
  [/\b(joke|funny|make me laugh)\b/, () => ({text: pickOne(CAT_JOKES), face: "happy"})],
  [/\b(fortune|future)\b/, () => { const f = fortune(); return {text: `🥠 ${f.text}`, acts: f.game ? [{label: "👀 Show me", show: f.game.appid}] : []}; }],
  [/\b(flip|coin|heads or tails)\b/, () => ({text: `*flips the coin off the table* …it's ${bold(Math.random() < 0.5 ? "heads" : "tails")}!`})],
  [/\b(what time|what day|date today|today'?s date)\b/, () => ({text: `it's ${new Date().toLocaleString(undefined, {weekday: "long", hour: "numeric", minute: "2-digit"})}. ${new Date().getHours() >= 23 || new Date().getHours() < 5 ? "aka bedtime 🌙" : "aka game time 🎮"}`})],
  [/\b(how old|your (?:birthday|age)|when were you born)\b/, () => {
    const L = catLife(), days = Math.floor((Date.now() - L.born) / 864e5);
    return {text: `we met ${days ? `${days} day${daySay(days)} ago` : "today"} (${new Date(L.born).toLocaleDateString(undefined, {month: "long", day: "numeric", year: "numeric"})}). that's my gotcha day 🎂`};
  }],
  [/\b(what are you doing|whatcha doing)\b/, () => ({text: DC.act ? `i'm ${DC.act.desc}.` : "just thinking about snacks."})],
  [/\b(who are you|what are you|your name)\b/, () => ({text: `i'm ${catName()}! i live in your game library and help you pick what to play. ${personality()}, apparently.`})],
  [/\b(dogs?|puppy|puppies)\b/, () => ({text: pickOne(["we don't talk about dogs.", "*hisses softly*", "a dog could never pick games this well."]), face: "grump"})],
  [/\b(help|what can you do|commands|what can i (?:say|ask))\b/, () => chatHelp()],
  [/\b(i'?m|i am|feeling|feel) (?:so |really |kinda |a bit )?(sad|down|tired|stressed|lonely|bad|anxious|upset)\b/, () => {
    const cozy = chatPick("something cozy");
    return {text: `*sits on your lap* i'm here 💗 ${cozy.acts ? "maybe something cozy helps? " + cozy.text.replace(/^[^*]*/, "") : "want me to pick something gentle?"}`, acts: cozy.acts, face: "love"};
  }],
  [/^(should|will|is|are|do|does|can|could|would|am|did|was|shall)\b.+\?$/, () => ({text: pickOne(CAT_8BALL)})],
];
function chatReply(raw) {
  const s = raw.toLowerCase().trim().replace(/\s+/g, " ");
  for (const [re, fn] of CHAT_RULES) {
    const m = s.match(re);
    if (m) { try { const r = fn(m, s, raw.trim()); if (r) return r; } catch (e) { console.error("chat", e); } }
  }
  const g = findGame(s);
  if (g) return aboutGame(g);
  return {text: pickOne(["mrrp? i don't know that one. try “what should I play?” or “help”", "*tilts head* 🤔", "i'm just a cat, but i'm listening. say “help” to see what i understand",
    "hmm. have you considered: snacks? (or say “help”)"]), face: "meh"};
}
const CHAT_SUGG = ["What should I play?", "Something short", "Something I've never played", "How are you?", "Do a trick!", "Tell me a joke", "What's my most played?", "Something cozy", "Roll a d20", "How many games do I have?"];
let chatBusy = false;
function chatCloseSoon(ms = 1300) { setTimeout(() => { const d = $("#chatDlg"); if (d && d.open) d.close(); }, ms); }
function chatHTML(t) { return esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\*([^*]+)\*/g, "<i>*$1*</i>"); }
function chatAdd(who, text, acts) {
  const log = $("#chatLog"); if (!log) return;
  const d = document.createElement("div");
  d.className = "cmsg " + who;
  d.innerHTML = `${who === "cat" ? `<svg class="cat"><use href="#cat"/></svg>` : ""}<div class="cb">${chatHTML(text)}${acts && acts.length ? `<div class="cacts">${acts.map((a, i) => `<button class="btn small" data-chat-act="${i}">${esc(a.label)}</button>`).join("")}</div>` : ""}</div>`;
  if (acts) d._acts = acts;
  log.appendChild(d); swapCats();
  log.scrollTop = log.scrollHeight;
}
function chatSugg() { const el = $("#chatSugg"); if (el) el.innerHTML = [...CHAT_SUGG].sort(() => Math.random() - 0.5).slice(0, 4).map(s => `<button class="chip" data-chat-say="${esc(s)}">${esc(s)}</button>`).join(""); }
function chatSend(text) {
  text = String(text || "").trim().slice(0, 200);
  if (!text || chatBusy) return;
  chatAdd("me", text);
  const L = catLife(); L.chats++; dayStat("chats"); needAdd("love", 1.5); addXP(1, "chat");
  chatBusy = true;
  const log = $("#chatLog"), typing = document.createElement("div");
  typing.className = "cmsg cat typing"; typing.innerHTML = `<svg class="cat"><use href="#cat"/></svg><div class="cb"><span></span><span></span><span></span></div>`;
  log.appendChild(typing); swapCats(); log.scrollTop = log.scrollHeight;
  setTimeout(() => {
    typing.remove(); chatBusy = false;
    const r = chatReply(text);
    chatAdd("cat", catVoice(r.text), r.acts);
    if (r.face) flashFace(r.face, 1800);
    snd(() => tone({f: 700 + Math.random() * 200, to: 900, d: 0.06, type: "triangle", v: 0.05}));
    savePrefs(); checkTrophies(); chatSugg();
  }, 380 + Math.random() * 520);
}
function openCatChat() {
  const d = $("#chatDlg");
  $("#chatName").textContent = catName();
  const m = moodOf(); $("#chatMood").textContent = `${m.ic} ${m.name}`;
  if (!$("#chatLog").children.length) {
    const L = catLife(), lv = bondInfo().lv;
    chatAdd("cat", catVoice(lv >= 5 ? `hi you!! 💗 what's up? (say “help” to see what i understand)` : `hi! i'm ${catName()}. you can ask me what to play, how i'm doing, or say “help” :3`));
    if (L.chats === 0) chatAdd("cat", catVoice("try: “something short I've never played” or “games like " + (LIB.filter(isGame).sort((a, b) => b.playtime - a.playtime)[0]?.name || "Portal") + "”"));
  }
  chatSugg();
  if (!d.open) d.showModal();
  $("#chatIn").focus();
}

/* ================================================================ 🐱 THE CAT'S PAGE (a tab) */
function needsHTML() {
  const n = catLife().needs;
  return Object.entries(NEED_INFO).map(([k, i]) => {
    const v = Math.round(n[k]);
    return `<div class="need ${v < 25 ? "low" : v > 80 ? "high" : ""}"><span class="ni">${i.ic}</span><span class="nn">${i.name}</span><div class="nbar"><i style="width:${v}%"></i></div><span class="nv">${v}%</span></div>`;
  }).join("");
}
const dcDoing = () => !dcOn() ? "relaxing off-screen (the desk cat is turned off)" : DC.act ? DC.act.desc : "thinking about snacks";
function renderCatTabName() { const t = $("#tCatName"); if (t) t.textContent = catName(); }
TABS.cat = el => {
  needsTick();
  const L = catLife(), b = bondInfo(), m = moodOf(), name = catName(), T = L.traits, P = typeof pantry === "function" ? pantry() : {treats: 0};
  const days = Math.floor((Date.now() - L.born) / 864e5);
  const draft = L.day ? diaryText(L.day, true) : "";
  const fav = BYID.get(L.fav);
  const bowlWait = L.bowlT + 3 * 3600e3 - Date.now();
  el.innerHTML = `<div class="catpage">
    <div class="cp-hero">
      <div class="cp-portrait"><div class="dc ${DC.el ? DC.cls.replace(/^dc ?/, "") : "sit"}" data-face="${faceNow() || "n"}" id="cpCat">${dcSVG()}</div></div>
      <div class="cp-id">
        <h2>${esc(name)} <span class="cp-mood" id="cpMood">${m.ic} ${esc(m.name)}</span></h2>
        <div class="muted">${esc(personality())} · ${days ? `together ${days} day${daySay(days)}` : "just met today"}${L.streak > 1 ? ` · ${L.streak}-day streak 🔥` : ""}</div>
        <div class="muted">Right now: <b id="cpDoing">${esc(dcDoing())}</b></div>
        <div class="cp-bond"><div class="row" style="gap:8px"><b>💗 Bond level ${b.lv}: ${esc(b.name)}</b><span class="spacer"></span><small class="muted">${b.next ? `${b.next - b.xp} xp to ${esc(BOND[b.lv].name)}` : "max bond: soulmates forever"}</small></div>
          <div class="nbar big"><i style="width:${Math.round(b.frac * 100)}%"></i></div></div>
      </div>
    </div>
    <div class="cp-acts">
      <button class="btn primary" data-cp="chat">💬 Talk <span class="kbd">K</span></button>
      <button class="btn" data-cp="feed">🐟 Treat <span class="muted">(${P.treats})</span></button>
      <button class="btn" data-cp="bowl" ${bowlWait > 0 ? `title="Refills in ${fmtMin(bowlWait / 60000)}"` : ""}>🥣 Fill bowl</button>
      <button class="btn" data-cp="brush">✨ Brush</button>
      <button class="btn ${LASER ? "on" : ""}" data-cp="laser">🔴 Laser <span class="kbd">L</span></button>
      <button class="btn ${YARN ? "on" : ""}" data-cp="yarn">🧶 ${YARN ? "Put the yarn away" : "Yarn"}</button>
      <button class="btn" data-cp="nap">💤 Nap time</button>
      <button class="btn" data-cp="come">🐾 Call over</button>
    </div>
    <div class="cp-grid">
      <section class="cp-card"><h3>How ${esc(name)} is doing</h3><div id="cpNeeds">${needsHTML()}</div>
        <div class="hint">Needs drift over time, a bit slower while the app is closed. Treats come from playing games; the bowl refills every 3 hours.</div></section>
      <section class="cp-card"><h3>Personality</h3>
        ${Object.entries(TRAIT_INFO).map(([k, i]) => `<div class="trait" title="Grows with ${esc(i.how)}"><span class="tl">${esc(i.lo)}</span><div class="tbar"><i style="left:${Math.round(T[k])}%"></i></div><span class="th">${i.ic} ${esc(i.hi)}</span></div>`).join("")}
        <div class="hint">It grows from how you treat it. Hover a bar to see what shapes it.</div></section>
      <section class="cp-card"><h3>Bond perks</h3><ul class="perks">${BOND.map((x, i) => `<li class="${i < b.lv ? "on" : ""}"><span class="pl">${i < b.lv ? "✓" : "Lv " + (i + 1)}</span>${esc(x.perk)}</li>`).join("")}</ul></section>
      <section class="cp-card"><h3>Memories</h3><ul class="mems">
        <li>🎂 Gotcha day: <b>${new Date(L.born).toLocaleDateString(undefined, {month: "long", day: "numeric"})}</b></li>
        <li>🗓️ Visits: <b>${L.visits}</b>${L.streak > 1 ? `, ${L.streak} days in a row` : ""}</li>
        <li>💖 Your favorite: <b>${fav ? esc(fav.name) : "you haven't told it yet (say “my favorite is …”)"}</b></li>
        <li>🔴 Red dots pounced: <b>${L.pounces}</b> · 🧶 Yarn swats: <b>${L.bats}</b></li>
        <li>🎁 Gifts brought: <b>${L.gifts}</b> · 🪄 Tricks: <b>${L.tricks}</b> · 🪑 Picks sat on: <b>${L.perches}</b></li>
        <li>💬 Chats: <b>${L.chats}</b> · 💤 Naps: <b>${L.naps}</b></li></ul></section>
      <section class="cp-card wide"><h3>📔 ${esc(name)}'s diary</h3>
        ${draft ? `<div class="dentry today"><span class="dd">Today</span><p>${esc(draft)}</p></div>` : ""}
        ${L.diary.slice(0, 10).map(e => `<div class="dentry"><span class="dd">${esc(new Date(e.d + "T12:00").toLocaleDateString(undefined, {weekday: "short", month: "short", day: "numeric"}))}</span><p>${esc(e.t)}</p></div>`).join("")}
        ${!draft && !L.diary.length ? `<div class="hint">${esc(name)} writes a little entry about each day you spend together. Check back tomorrow :3</div>` : ""}</section>
    </div></div>`;
};
let cpT = 0;
function refreshCatTab(full) {
  if (tab !== "cat") return;
  if (full) { renderList(); return; }
  const n = $("#cpNeeds"); if (n) n.innerHTML = needsHTML();
  const d = $("#cpDoing"); if (d) d.textContent = dcDoing();
  const m = $("#cpMood"); if (m) { const o = moodOf(); m.textContent = `${o.ic} ${o.name}`; }
  const c = $("#cpCat"); if (c) { c.className = "dc " + (DC.el ? DC.cls.replace(/^dc ?/, "") : "sit"); c.dataset.face = faceNow() || "n"; }
  for (const b of $$('[data-cp="laser"]')) b.classList.toggle("on", !!LASER);
}

/* ================================================================ hats, trophies, events, wiring */
HATS.push(
  {id: "bell", ic: "🔔", name: "Bell collar", need: "Reach bond level 5 with your cat", ok: () => bondInfo().lv >= 5},
  {id: "star", ic: "🌟", name: "Golden star", need: "Become soulmates (bond level 10)",  ok: () => bondInfo().lv >= 10},
);
TROPHIES.push(
  {id: "bond3",    ic: "🤝", name: "Getting along",         desc: "Reach bond level 3 with your cat",          test: () => bondInfo().lv >= 3},
  {id: "bond5",    ic: "💞", name: "Pals",                  desc: "Reach bond level 5 with your cat",          test: () => bondInfo().lv >= 5},
  {id: "bond8",    ic: "💖", name: "Best friends",          desc: "Reach bond level 8 with your cat",          test: () => bondInfo().lv >= 8},
  {id: "bond10",   ic: "🌟", name: "Soulmates",             desc: "Reach bond level 10 with your cat",         test: () => bondInfo().lv >= 10},
  {id: "laser25",  ic: "🔴", name: "Red dot hunter",        desc: "Let the cat pounce on the laser 25 times",  test: () => catLife().pounces >= 25},
  {id: "yarn30",   ic: "🧶", name: "Yarn wrangler",         desc: "Watch the cat swat the yarn 30 times",      test: () => catLife().bats >= 30},
  {id: "chat25",   ic: "💬", name: "Heart to heart",        desc: "Send the cat 25 messages",                  test: () => catLife().chats >= 25},
  {id: "diary7",   ic: "📔", name: "Dear diary",            desc: "Let the cat write 7 diary entries",         test: () => catLife().diary.length >= 7},
  {id: "gift1",    ic: "🎁", name: "A gift? For me?",       desc: "Open a gift the cat brought you",           test: () => catLife().gifts >= 1},
  {id: "trick5",   ic: "🪄", name: "Show-off",              desc: "See the cat do 5 tricks",                   test: () => catLife().tricks >= 5},
  {id: "perch5",   ic: "🪑", name: "Mine now",              desc: "Let the cat sit on 5 of your picks",        test: () => catLife().perches >= 5},
  {id: "toss",     ic: "🙀", name: "Lands on its feet",     desc: "Pick up the cat and throw it (gently)",     test: () => catLife().tosses >= 1},
  {id: "pampered", ic: "🛁", name: "Pampered",              desc: "Get all four of the cat's needs above 90%", test: () => Object.values(catLife().needs).every(v => v >= 90)},
  {id: "gotcha",   ic: "🎂", name: "Gotcha day",            desc: "Celebrate a year with your cat",            test: c => (c.gotchas || 0) >= 1},
);

const _petCB = pet;
pet = function () {
  const was = Date.now() < grumpyUntil, g0 = grumpyUntil;
  _petCB();
  if (was) { flashFace("grump", 1600); dcEmote("💢", 1400); return; }
  if (grumpyUntil !== g0) {
    nudge("sassy", 2); needAdd("love", -3); flashFace("grump", 2600); dcEmote("💢", 2000);
    if (DC.el && !DC.held && !dcStill()) dcDo(actPose("stand", "spook", 1.3));
    savePrefs(); return;
  }
  needAdd("love", 5); needAdd("fun", 1); nudge("cuddly", 0.35); addXP(2, "pet"); dayStat("pets");
  flashFace(bondInfo().lv >= 5 && Math.random() < 0.3 ? "love" : "happy", 1300); dcEmote("💗", 1200);
  checkTrophies(); refreshCatTab();
};
const _feedCatCB = feedCat;
feedCat = function (fromTray) {
  const r = _feedCatCB(fromTray);
  if (r.ok) { needAdd("food", 22); needAdd("love", 2); addXP(4, "feed"); dayStat("treats"); if (!fromTray) { dcEmote("🐟", 1600); flashFace("happy", 1500); } savePrefs(); checkTrophies(); refreshCatTab(true); }
  return r;
};
const _zoomiesCB = zoomies;
zoomies = function (force) {
  if (!DC.el || dcStill()) return _zoomiesCB(force);
  if (!force && (catPrefs().zoomies === false || fxMode() === "chill" || document.visibilityState !== "visible" || document.querySelector("dialog[open]") || $(".saver"))) return;
  if (DC.act && ["laser", "yarn", "perch", "held", "fall", "jump"].includes(DC.act.name)) return;
  dcDo(actZoomies());
};
const _renderCatSettingsCB = renderCatSettings;
renderCatSettings = function () { _renderCatSettingsCB(); $("#sDesk").checked = dcOn(); };

on("picked", g => {
  needAdd("fun", 3); addXP(1, "pick"); nudge("curious", 0.12); dayStat("picks"); dayStat("games", g.name);
  flashFace("happy", 1800);
  if (DC.el && !dcStill() && !DC.held && bondInfo().lv >= 4 && Math.random() < 0.55 && !["laser", "yarn", "gift", "zoomies"].includes(DC.act?.name))
    setTimeout(() => { if (DC.el && !DC.held && dcPerchSpot()) dcDo(actPerch()); }, 750);
});
on("spinStart", () => flashFace("wow", 1600));
on("reroll", () => nudge("sassy", 0.15));
on("logged", (g, e) => { if (e && e.backfill) return; needAdd("fun", 6); needAdd("love", 3); addXP(5, "play"); dayStat("played", g.name); nudge("curious", 0.2); });
on("fxMode", () => { if (DC.el && !DC.held) { dcEmote(FX_MODES[fxMode()]?.ic || "✨", 1400); if (!dcStill() && Math.random() < 0.6) setTimeout(() => { if (DC.el && !DC.held && !LASER && !YARN) dcDo(dcThink()); }, 1500); } });
on("key", e => {
  const k = e.key.toLowerCase();
  if (k === "k") { e.preventDefault(); openCatChat(); }
  else if (k === "l") laserToggle();
  else if (e.key === "Escape" && LASER) laserToggle(false);
});
on("cleared", what => {
  if (what === "trophies" || what === "everything") {
    delete PREFS.catLife;
    if (what === "trophies") { catLife(); laserToggle(false); yarnRemove(); $("#catGift")?.remove(); applyFace(); refreshCatTab(true); }
  }
});

function catGreet(gap) {
  const L = catLife(), now = new Date(), b = new Date(L.born), name = catName();
  const yrs = now.getFullYear() - b.getFullYear();
  if (yrs >= 1 && now.getMonth() === b.getMonth() && now.getDate() === b.getDate() && L.gotcha !== clDay()) {
    L.gotcha = clDay(); cnt("gotchas", 1); savePrefs(); checkTrophies();
    if (!reducedMotion()) confetti(80);
    return say(`🎂 it's our gotcha day!! ${yrs} year${daySay(yrs)} together 💗`, 6000, true);
  }
  const days = gap / 864e5, hr = now.getHours();
  let t = "";
  if (days >= 2) t = `you were gone ${Math.floor(days)} days!! i counted every single one 😿 (ok, i napped a lot)`;
  else if (gap > 16 * 3600e3) t = hr < 5 ? "it's late… one game, then bed? 🌙" : hr < 12 ? "good morning! ☀️ ready to pick something?" : hr < 18 ? "good afternoon! :3" : "good evening 🌙 game time?";
  else if (L.streak >= 3 && Math.random() < 0.5) t = `${L.streak} days in a row! i like this routine :3`;
  if (catLife().needs.food < 30) t += (t ? " " : "") + "also… i'm a little hungry 🐟";
  if (t) say(t, 5200);
}

(() => {
  $('[data-tab="stats"]').insertAdjacentHTML("afterend", `<button class="tab" data-tab="cat">🐱 <span id="tCatName">Biscuit</span></button>`);
  $$("#catField .row").pop().insertAdjacentHTML("beforeend", `<label class="toggle" style="flex:none"><input type="checkbox" id="sDesk"><span class="sw"></span>🐈 Desk cat (walks around the window)</label>`);
  $(".keys").insertAdjacentHTML("beforeend", `<span class="kbd2">K</span><span>Talk to the cat</span><span class="kbd2">L</span><span>Laser pointer (the cat chases it)</span>`);
  document.body.insertAdjacentHTML("beforeend", `
    <dialog id="chatDlg" class="chatdlg" style="width:min(540px,94vw)"><div class="dh"><svg class="cat"><use href="#cat"/></svg><h3>Talk to <span id="chatName"></span></h3><span class="chatmood" id="chatMood"></span><span class="spacer"></span><button class="icon-btn" data-dlg-close>✕</button></div>
      <div class="db"><div class="chatlog" id="chatLog" aria-live="polite"></div><div class="chips chatsugg" id="chatSugg"></div>
        <div class="row" style="gap:8px"><input class="num" id="chatIn" placeholder="Say something… (try “something short”)" maxlength="200" style="flex:1" autocomplete="off"><button class="btn primary" id="chatGo">Send</button></div></div></dialog>`);
})();

on("init", () => {
  const L = catLife(), gap = L.seen ? Date.now() - L.seen : 0, today = clDay();
  needsTick(); dayRoll();
  if (L.lastDay !== today) {
    const y = new Date(); y.setDate(y.getDate() - 1);
    L.streak = L.lastDay === clDay(y) ? L.streak + 1 : 1;
    L.lastDay = today; L.visits++; addXP(8, "visit");
  }
  savePrefs(); renderCatTabName();
  setTimeout(() => catGreet(gap), 5600);
  setInterval(() => { needsTick(); applyFace(); refreshCatTab(); }, 5000);
  scheduleBlink(); applyFace();
  if (dcOn()) dcMount();
  $(".catwrap").addEventListener("mouseenter", () => { hoverCatT = Date.now(); });
  $(".catwrap").addEventListener("mouseleave", () => { hoverCatT = 0; });
  $(".catwrap").addEventListener("contextmenu", e => { e.preventDefault(); openCatChat(); });
  $("#pickBtn")?.addEventListener("mouseenter", () => { faceHover = "wow"; applyFace(); });
  $("#pickBtn")?.addEventListener("mouseleave", () => { faceHover = null; applyFace(); });
  $("#sDesk").onchange = e => {
    catPrefs().desk = e.target.checked; savePrefs();
    if (e.target.checked) { dcMount(); dcEmote("👋", 1500); } else dcUnmount();
    refreshCatTab(true);
  };
  $("#chatGo").onclick = () => { const i = $("#chatIn"); chatSend(i.value); i.value = ""; i.focus(); };
  $("#chatIn").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $("#chatGo").click(); } });
  document.addEventListener("click", e => {
    const t = e.target;
    const sg = t.closest("[data-chat-say]"); if (sg) { chatSend(sg.dataset.chatSay); $("#chatIn").focus(); }
    const ca = t.closest("[data-chat-act]");
    if (ca) {
      const a = ca.closest(".cmsg")._acts?.[+ca.dataset.chatAct]; if (!a) return;
      if (a.show) { const g = BYID.get(a.show); if (g) { $("#chatDlg").close(); show(g); $("#main").scrollTo({top: 0, behavior: "smooth"}); } }
      else if (a.say) chatSend(a.say);
    }
    const cp = t.closest("[data-cp]");
    if (cp) {
      const k = cp.dataset.cp;
      if (k === "chat") openCatChat();
      else if (k === "feed") feedCat();
      else if (k === "bowl") fillBowl();
      else if (k === "brush") brushCat();
      else if (k === "laser") laserToggle();
      else if (k === "yarn") yarnToggle();
      else if (k === "nap") { if (DC.el) { dcDo(actNap(60)); say("ok… just a little one… 💤", 2000, true); } else toast("Turn on the desk cat first 🐈"); }
      else if (k === "come") { if (DC.el) { dcDo(dcStill() ? actIdle(3) : actCome()); snd(meow); } else toast("Turn on the desk cat first 🐈"); }
    }
    const gift = t.closest("#catGift"); if (gift) openGift(gift);
  });
  document.addEventListener("mousemove", e => {
    DC.mx = e.clientX; DC.my = e.clientY; DC.mT = performance.now();
    if (LASER) laserMove(e.clientX, e.clientY);
  }, {passive: true});
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") dcStart(); });
  addEventListener("resize", () => { if (!DC.el) return; DC.x = clamp(DC.x, 0, dcXMax()); if (!DC.act || !["jump", "fall", "held", "perch"].includes(DC.act.name)) DC.y = dcFloor(); dcRender(); });
  $("#main").addEventListener("scroll", () => { if (DC.act && ["perch", "toperch"].includes(DC.act.name)) dcDo(actFall(0, 0)); }, {passive: true});
});
on("tab", t => { if (t === "cat") { renderCatTabName(); } });
on("fxMode", () => refreshCatTab());
const _sCatNameRename = () => renderCatTabName();
document.addEventListener("input", e => { if (e.target.id === "sCatName") _sCatNameRename(); });

function dcMount() {
  if (DC.el || !dcOn()) return;
  const el = document.createElement("div");
  el.id = "deskcat"; el.className = "dc sit";
  el.title = `${catName()}: click to pet, drag to carry, right-click to talk`;
  el.innerHTML = `<div class="dc-body">${dcSVG()}</div><span class="dc-emo"></span><span class="dc-carry"></span>`;
  document.body.appendChild(el);
  Object.assign(DC, {el, body: el.firstElementChild, svg: el.querySelector(".dcsvg"), emo: el.querySelector(".dc-emo"), carry: el.querySelector(".dc-carry"), cls: "", act: null, held: false, zoom: false, sleeping: false, wasNap: false});
  DC.svg.addEventListener("animationend", e => { if (e.animationName === "dcland") DC.svg.classList.remove("land"); });
  DC.x = clamp(innerWidth * (0.38 + Math.random() * 0.4), 4, dcXMax()); DC.y = dcFloor(); DC.face = Math.random() < 0.5 ? 1 : -1;
  dcBind(el);
  dcDo(napping ? actNap(1e9, true) : actIdle(2.5, "sit"));
  applyFace(); dcRender(); dcStart();
}
function dcUnmount() {
  laserToggle(false); yarnRemove(); $("#catGift")?.remove();
  if (DC.act && DC.act.end) DC.act.end(DC.act);
  cancelAnimationFrame(DC.raf); DC.raf = 0;
  DC.el?.remove(); Object.assign(DC, {el: null, act: null, held: false, zoom: false, sleeping: false});
}
