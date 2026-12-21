"use strict";
/* =====================================================================
   plus.js: picking engine v4 + more features
   engine:   🌙 Tonight (time / mood / friends), 📚 series order, in-the-moment
             mood (rerolls, 3-choice picks, showdown duels), acceptance learning
             (what you actually play vs reroll), 🔭 exploration bonus, seasons,
             long-term rotation, 📌 play-later queue
   features: Tonight bar, play-later queue tab, weekly quests, play calendar &
             streaks, "pick up where you left off", copy/share, undo hide,
             more trophies
   ===================================================================== */

/* ---------------------------------------------------------- new sliders */
FACTORS.splice(FACTORS.findIndex(f => f.k === "variety"), 0,
  {k:"tonight", ic:"🌙", name:"Tonight",      desc:"The Tonight bar: time, mood & who's playing", max:200},
  {k:"series",  ic:"📚", name:"Series order", desc:"Next in a series you started, first games first", max:200},
  {k:"explore", ic:"🔭", name:"Explore",      desc:"Kinds of games you're rarely shown", max:200});
const V4_MIX = {balanced:{tonight:100, series:80, explore:35}, backlog:{tonight:100, series:110, explore:30},
  comfort:{tonight:100, series:40, explore:0}, gems:{tonight:100, series:60, explore:90}, nostalgia:{tonight:100, series:50, explore:20},
  quick:{tonight:130, series:40, explore:20}, chaos:{tonight:60, series:0, explore:100}};
for (const [k, v] of Object.entries(V4_MIX)) if (VIBES[k]) Object.assign(VIBES[k].m, v);

const traitsOf = g => {
  const k = g.tags.length * 1000 + g.genres.length * 30 + g.categories.length;
  if (!g._at || g._atk !== k) { g._at = new Set([...g.tags, ...g.genres, ...g.categories]); g._atk = k; }
  return g._at;
};
const specificTags = g => [...tagSet(g)].filter(t => !GENERIC_TAGS.has(t));
const nowS = () => Math.floor(NOW());
function cnt(k, add = 0) { const c = C(); c[k] = (c[k] || 0) + add; return c[k]; }

/* ================================================================ 🌙 TONIGHT */
const TN_TIME = {any: {ic: "🕐", name: "Any length"}, short: {ic: "⚡", name: "~30 min"}, medium: {ic: "🍿", name: "A couple hours"}, long: {ic: "🌌", name: "All evening"}};
const TN_FRIENDS = {any: {ic: "🙂", name: "Anyone"}, solo: {ic: "🐱", name: "Just me"}, online: {ic: "🌐", name: "Online friends"}, couch: {ic: "🛋️", name: "Couch co-op"}};
const TN_MOODS = {
  cozy:     {ic: "🧸", name: "Cozy",     tags: ["Cozy", "Relaxing", "Cute", "Wholesome", "Farming Sim", "Life Sim", "Casual", "Family Friendly", "Building", "Colorful"]},
  intense:  {ic: "🔥", name: "Intense",  tags: ["Fast-Paced", "Shooter", "Difficult", "Souls-like", "Bullet Hell", "Hack and Slash", "Fighting", "Action Roguelike", "FPS", "Character Action Game"]},
  story:    {ic: "📖", name: "Story",    tags: ["Story Rich", "Narrative", "Visual Novel", "Choices Matter", "Multiple Endings", "Interactive Fiction", "RPG", "Lore-Rich", "Adventure"]},
  brainy:   {ic: "🧠", name: "Brainy",   tags: ["Puzzle", "Strategy", "Turn-Based", "Logic", "Tactical", "Turn-Based Tactics", "Deckbuilder", "Management", "Automation", "Programming"]},
  spooky:   {ic: "👻", name: "Spooky",   tags: ["Horror", "Psychological Horror", "Survival Horror", "Zombies", "Gothic", "Dark", "Lovecraftian", "Supernatural"]},
  creative: {ic: "🎨", name: "Creative", tags: ["Sandbox", "Building", "Crafting", "Base Building", "City Builder", "Level Editor", "Design & Illustration", "Colony Sim"]},
  explore:  {ic: "🧭", name: "Explore-y", tags: ["Exploration", "Open World", "Atmospheric", "Metroidvania", "Space", "Sci-fi", "Fantasy", "Walking Simulator"]},
  silly:    {ic: "🤪", name: "Silly",    tags: ["Funny", "Comedy", "Party Game", "Physics", "Memes", "Cartoony", "Parody"]},
};
// how well a game fits a short session: +1 = pick-up-and-play, −1 = needs a long sit-down
const SHORT_T = ["Roguelike", "Roguelite", "Arcade", "Puzzle", "Racing", "Card Game", "Deckbuilder", "Fighting", "Sports", "Party Game", "Rhythm",
  "Score Attack", "Shoot 'Em Up", "Bullet Hell", "Platformer", "Casual", "Action Roguelike", "Short", "Local Multiplayer"];
const LONG_T = ["RPG", "JRPG", "CRPG", "Open World", "Story Rich", "Grand Strategy", "4X", "City Builder", "MMORPG", "Massively Multiplayer", "Survival",
  "Colony Sim", "Sandbox", "Metroidvania", "Souls-like", "Simulation", "Management", "Automation", "Base Building", "Exploration"];
function TN() {
  const t = PREFS.tonight = PREFS.tonight || {};
  if (!t.time) t.time = "any"; if (!Array.isArray(t.moods)) t.moods = []; if (!t.friends) t.friends = "any";
  return t;
}
function sessionFit(g) {
  const T = traitsOf(g); let s = 0, n = 0;
  for (const t of SHORT_T) if (T.has(t)) { s++; n++; }
  for (const t of LONG_T) if (T.has(t)) { s--; n++; }
  let fit = n ? s / n : 0;
  if (g.median_playtime) fit = 0.7 * fit + 0.3 * clamp((600 - g.median_playtime) / 600, -1, 1);
  return fit;
}
const ONLINE_T = ["Online Co-op", "Online Co-Op", "Multi-player", "Online PvP", "Co-op", "Multiplayer", "Massively Multiplayer", "MMORPG", "Cross-Platform Multiplayer"];
const COUCH_T = ["Shared/Split Screen", "Shared/Split Screen Co-op", "Shared/Split Screen PvP", "Local Co-Op", "Local Multiplayer", "Split Screen", "Remote Play Together"];
SCORE_HOOKS.push((g, add) => {
  const t = TN();
  if (t.time !== "any") {
    const fit = sessionFit(g), slowStart = g.playtime < 60 && fit < -0.2;
    if (t.time === "short") add("tonight", 2 ** (1.4 * fit) * (slowStart ? 0.6 : 1),
      fit > 0.2 ? "⚡ Good for a quick session" : fit < -0.2 ? (slowStart ? "⚡ Long game, slow to get into" : "⚡ Better with more time") : "⚡ Could work in 30 min");
    else if (t.time === "long") add("tonight", 2 ** (-1.1 * fit) * (slowStart ? 1.25 : 1),
      fit < -0.2 ? "🌌 Great for a long session" : fit > 0.2 ? "🌌 More of a quick-session game" : "🌌 Fine for an evening");
    else add("tonight", 2 ** (0.5 - 1.1 * Math.abs(fit)), Math.abs(fit) < 0.35 ? "🍿 Nice for a couple of hours" : fit > 0 ? "🍿 Might be over quick" : "🍿 Hard to fit into a couple hours");
  }
  if (t.moods.length) {
    const T = traitsOf(g); let best = 0, bm = null, bt = [];
    for (const m of t.moods) {
      const hit = TN_MOODS[m].tags.filter(x => T.has(x));
      if (hit.length > best) { best = hit.length; bm = m; bt = hit; }
    }
    add("tonight", best ? 1.7 ** Math.min(3, best) : 0.4,
      best ? `${TN_MOODS[bm].ic} ${TN_MOODS[bm].name}: ${bt.slice(0, 2).join(", ")}` : `Not very ${t.moods.map(m => TN_MOODS[m].name.toLowerCase()).join(" or ")}`);
  }
  if (t.friends !== "any") {
    const T = traitsOf(g);
    const online = ONLINE_T.some(x => T.has(x)), couch = COUCH_T.some(x => T.has(x));
    const solo = T.has("Single-player") || T.has("Singleplayer") || (!online && !couch);
    if (t.friends === "solo") add("tonight", solo ? 1.3 : 0.3, solo ? "🐱 Plays great solo" : "🐱 Really wants other people");
    if (t.friends === "online") add("tonight", online ? 3 : 0.2, online ? "🌐 Online co-op / multiplayer" : "🌐 No online multiplayer");
    if (t.friends === "couch") add("tonight", couch ? 3.5 : 0.15, couch ? "🛋️ Couch co-op / split screen" : "🛋️ No couch co-op");
  }
});

/* ================================================================ 🎄 SEASONS */
const SEASONS = [
  {months: [11, 0], ic: "🎄", name: "Festive season", tags: ["Christmas", "Winter", "Snow", "Cozy", "Family Friendly", "Cute", "Wholesome", "Relaxing"]},
  {months: [9], ic: "🎃", name: "Spooky season", tags: ["Horror", "Psychological Horror", "Survival Horror", "Zombies", "Gothic", "Dark", "Lovecraftian", "Supernatural"]},
  {months: [1], ic: "💘", name: "Valentine's month", tags: ["Romance", "Dating Sim", "Cute", "Co-op", "Wholesome"]},
  {months: [5, 6, 7], ic: "🏖️", name: "Summer vibes", tags: ["Open World", "Exploration", "Sailing", "Fishing", "Racing", "Sports", "Beach", "Relaxing"]},
];
const season = () => SEASONS.find(s => s.months.includes(new Date().getMonth())) || null;
SCORE_HOOKS.push((g, add) => {
  const s = season(); if (!s) return;
  const T = traitsOf(g), hit = s.tags.filter(t => T.has(t));
  if (hit.length) add("mood", 1.3 ** Math.min(2, hit.length), `${s.ic} ${s.name}: ${hit.slice(0, 2).join(", ")}`);
});

/* ================================================================ 📚 SERIES */
const ROMAN = {i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10};
function seriesOf(name) {
  let n = name.replace(/[™®©]/g, "").replace(/\s+[:\-–—]\s.*$/, "").replace(/:\s.*$/, "")
    .replace(/\b(remastered|remake|definitive edition|goty edition|game of the year edition|complete edition|deluxe edition|enhanced edition|anniversary edition|hd)\b/ig, "").trim();
  let num = 1;
  const m = n.match(/\s+(\d{1,2}|i{1,3}|iv|vi{0,3}|v|ix|x|zero)$/i);
  if (m) { const k = m[1].toLowerCase(); num = k === "zero" ? 0 : (ROMAN[k] ?? +k); n = n.slice(0, m.index).trim(); }
  return {title: n, key: n.toLowerCase(), num};
}
let SERIES = new Map(), SERIES_KEY = "";
function buildSeries() {
  const key = LIB.length + "|" + (LIB[0] && LIB[0].appid);
  if (key === SERIES_KEY) return; SERIES_KEY = key;
  const groups = new Map();
  for (const g of LIB) {
    if (g.type !== "game" && g.type !== "unknown") continue;
    const s = seriesOf(g.name); if (s.key.length < 3) continue;
    if (!groups.has(s.key)) groups.set(s.key, []);
    groups.get(s.key).push({g, num: s.num, title: s.title});
  }
  SERIES = new Map();
  for (const list of groups.values()) {
    if (list.length < 2 || new Set(list.map(x => x.num)).size < 2) continue;
    list.sort((a, b) => a.num - b.num || (a.g.release_year || 0) - (b.g.release_year || 0));
    const title = list.reduce((s, x) => x.title.length < s.length ? x.title : s, list[0].title);
    list.forEach((x, i) => SERIES.set(x.g.appid, {list, idx: i, num: x.num, title}));
  }
}
function seriesStatus(g) {
  const s = SERIES.get(g.appid); if (!s) return null;
  const prev = s.list.filter(x => x.num < s.num);
  if (g.playtime < 120 && prev.length && prev.every(x => x.g.playtime >= 120)) return {kind: "next", s};
  const skipped = prev.find(x => x.g.playtime < 60);
  if (g.playtime < 60 && skipped) return {kind: "first", s, first: skipped.g};
  return {kind: "in", s};
}
SCORE_HOOKS.push((g, add) => {
  const st = seriesStatus(g); if (!st) return;
  if (st.kind === "next") add("series", 1.9, `Next up in the ${st.s.title} series`);
  else if (st.kind === "first") add("series", 0.55, `Maybe play ${st.first.name} first?`);
  const sib = st.s.list.find(x => x.g.appid !== g.appid && PREFS.seen[x.g.appid] && NOW() - PREFS.seen[x.g.appid] < 6 * 3600);
  if (sib) add("series", 0.6, `${sib.g.name} was just shown`);
});
on("resultExtra", g => {
  const s = SERIES.get(g.appid); if (!s) return "";
  return `<div class="seriesrow">📚 <b>${esc(s.title)}</b> series:
    ${s.list.map(x => `<span class="sx ${x.g.appid === g.appid ? "here" : ""} ${x.g.playtime >= 120 ? "done" : ""}" data-series-go="${x.g.appid}" title="${esc(x.g.name)} · ${esc(fmtHours(x.g.playtime))}">${x.g.playtime >= 120 ? "✓ " : ""}${esc(x.g.name)}</span>`).join(`<span class="dim">→</span>`)}</div>`;
});

/* ================================================================ 🫧 IN-THE-MOMENT MOOD
   Rerolls, which of 3 choices you take and showdown duels teach a short-lived
   "right now" mood (2-hour half-life), separate from long-term taste.        */
function sessNudge(g, amt) {
  if (!PREFS.learn || !g) return;
  const S = PREFS.sess = PREFS.sess || {};
  for (const t of specificTags(g).slice(0, 5)) {
    const o = S[t];
    S[t] = {v: clamp((o ? o.v * decay(o.t, 2 / 24) : 0) + amt, -3, 3), t: nowS()};
  }
  for (const [t, o] of Object.entries(S)) if (Math.abs(o.v * decay(o.t, 2 / 24)) < 0.05) delete S[t];
}
SCORE_HOOKS.push((g, add) => {
  const S = PREFS.sess; if (!S || !PREFS.learn) return;
  const hits = [];
  for (const t of tagSet(g)) { const o = S[t]; if (o) { const v = o.v * decay(o.t, 2 / 24); if (Math.abs(v) > 0.1) hits.push([t, v]); } }
  if (!hits.length) return;
  const s = clamp(hits.reduce((a, h) => a + h[1], 0) / Math.sqrt(hits.length), -2.5, 2.5);
  hits.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const top = hits.filter(h => Math.sign(h[1]) === Math.sign(s)).slice(0, 2).map(h => h[0]).join(" & ");
  add("taste", 2 ** (0.6 * s), s > 0 ? `In the mood for ${top} right now` : `Not feeling ${top} right now`);
});

/* ================================================================ 🎯 ACCEPTANCE + 🔭 EXPLORATION
   A tiny bandit over tags. Each tag tracks how often its games were shown (n),
   played after a pick (a) and rerolled (b), all fading with a 90-day half-life.
   · acceptance: Bayesian rate (a + 3μ)/(a + b + 3) vs your overall rate μ
   · exploration: tags you're rarely shown get a bonus ∝ 1/√(1+n), UCB-style   */
function arm(t) {
  const B = PREFS.bandit = PREFS.bandit || {};
  const o = B[t] || (B[t] = {a: 0, b: 0, n: 0, t: nowS()});
  const d = decay(o.t, 90); o.a *= d; o.b *= d; o.n *= d; o.t = nowS();
  return o;
}
function banditUpdate(g, field, amt) {
  if (!g) return;
  const ts = specificTags(g).slice(0, 6); if (!ts.length) return;
  const w = amt / Math.sqrt(ts.length);
  for (const t of ts) arm(t)[field] += w;
  const B = PREFS.bandit, keys = Object.keys(B);
  if (keys.length > 600) keys.sort((x, y) => B[x].n - B[y].n).slice(0, keys.length - 500).forEach(k => delete B[k]);
}
let BAND = null;
function buildBandit() {
  const B = PREFS.bandit || {}; let A = 0, Bt = 0, N = 0;
  const live = new Map();
  for (const [t, o] of Object.entries(B)) {
    const d = decay(o.t, 90), x = {a: o.a * d, b: o.b * d, n: o.n * d};
    live.set(t, x); A += x.a; Bt += x.b; N += x.n;
  }
  BAND = {live, mu: (A + 1) / (A + Bt + 2), outcomes: A + Bt, N, avgNov: 1};
  if (N >= 10) {
    let s = 0, k = 0;
    for (const g of POOL) { const v = novelty(g); if (v != null) { s += v; k++; } }
    BAND.avgNov = k ? s / k : 1;
  }
}
function novelty(g) {
  const ts = specificTags(g).slice(0, 6); if (!ts.length) return null;
  return ts.reduce((s, t) => s + 1 / Math.sqrt(1 + ((BAND.live.get(t) || {}).n || 0)), 0) / ts.length;
}
SCORE_HOOKS.push((g, add) => {
  if (!BAND) return;
  const ts = specificTags(g).slice(0, 6); if (!ts.length) return;
  if (BAND.outcomes >= 3 && PREFS.learn) {
    let sw = 0, sm = 0, best = null, bd = 0;
    for (const t of ts) {
      const x = BAND.live.get(t); if (!x || x.a + x.b < 0.3) continue;
      const m = (x.a + 3 * BAND.mu) / (x.a + x.b + 3), w = x.a + x.b;
      sw += w; sm += w * m;
      if (Math.abs(m - BAND.mu) * Math.sqrt(w) > bd) { bd = Math.abs(m - BAND.mu) * Math.sqrt(w); best = [t, m]; }
    }
    if (sw > 0) {
      const m = sm / sw, f = clamp((m / BAND.mu) ** 1.2, 0.5, 2);
      if (Math.abs(Math.log(f)) > 0.03 && best)
        add("taste", f, f > 1 ? `You usually play the ${best[0]} picks (${Math.round(best[1] * 100)}%)` : `You usually reroll ${best[0]} picks`);
    }
  }
  if (BAND.N >= 10) {
    const v = novelty(g);
    if (v != null) {
      const f = clamp((v / BAND.avgNov) ** 1.5, 0.6, 2.2);
      const ex = ts.map(t => [t, (BAND.live.get(t) || {}).n || 0]).sort((a, b) => a[1] - b[1]);
      add("explore", f, f >= 1 ? `Rarely shown: ${ex[0][0]}` : `Shown a lot: ${ex[ex.length - 1][0]}`);
    }
  }
});

/* ================================================================ 🔁 LONG-TERM ROTATION
   Remembers when each game last came up (for a year). Games that haven't been
   shown in 2+ months get a gentle nudge, so the whole library rotates through. */
function markShown(ids) {
  const S = PREFS.shownAt = PREFS.shownAt || {}, t = nowS();
  for (const id of ids) S[id] = t;
  for (const [id, ts] of Object.entries(S)) if (t - ts > 365 * DAY) delete S[id];
}
SCORE_HOOKS.push((g, add) => {
  const S = PREFS.shownAt; if (!S || Object.keys(S).length < 15) return;
  const t = S[g.appid];
  if (!t) add("variety", 1.15, "Hasn't come up yet");
  else if (NOW() - t > 60 * DAY) add("variety", 1.1, `Last came up ${ago(t)}`);
});

/* ================================================================ 📌 PLAY-LATER QUEUE */
const queue = () => (PREFS.queue = PREFS.queue || []);
const inQueue = id => queue().some(q => q.appid === id);
function toggleQueue(g) {
  if (inQueue(g.appid)) { PREFS.queue = queue().filter(q => q.appid !== g.appid); toast("Removed from your play-later queue"); sfx("pop"); }
  else { queue().push({appid: g.appid, t: nowS()}); toast(`📌 ${g.name} is in your play-later queue`); sfx("up"); }
  savePrefs(); computeOdds(); renderQueueCount(); if (view === "game") renderResult(); if (tab === "queue") renderList();
  checkTrophies();
}
SCORE_HOOKS.push((g, add) => { if (inQueue(g.appid)) add("votes", 2.5, "📌 In your play-later queue"); });
function renderQueueCount() { const n = queue().filter(q => BYID.has(q.appid)).length; $("#tQueue").textContent = n || ""; }
TABS.queue = el => {
  const list = queue().map(q => ({q, g: BYID.get(q.appid)})).filter(x => x.g);
  el.innerHTML = list.length
    ? `<div class="listbar">${list.length} game${list.length === 1 ? "" : "s"} waiting for you<span class="spacer"></span>
        <button class="btn small danger" data-clear-what="queue">🧹 Clear queue</button><button class="btn small primary" id="pickQueue">🎲 Pick from my queue</button></div>
      <div class="grid">${list.map(({q, g}) => card(g, `<div class="qmeta"><span class="dim">added ${ago(q.t)}</span><button class="btn small" data-unqueue="${g.appid}">Remove</button></div>`)).join("")}</div>`
    : `<div class="list-empty">📌 Nothing queued yet! Hit <b>Play later</b> on a game (or press <span class="kbd2">Q</span>) to save it for later.
        Queued games also get a ×2.5 boost in the picker.</div>`;
};

/* ================================================================ 📜 WEEKLY QUESTS */
function weekStart(d = new Date()) { const m = new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7); return m; }
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function seeded(str) {
  let h = 2166136261; for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
const QUEST_TYPES = [
  {id: "fresh",   ic: "🌱", text: () => "Play a game you've never played", goal: 1, test: (e) => e.hours === 0},
  {id: "barely",  ic: "📚", text: () => "Play something you've barely touched (under 2 h)", goal: 1, test: (e) => e.hours != null && e.hours < 2},
  {id: "dusty",   ic: "🕸️", text: () => "Dust one off: a game you haven't played in 6+ months", goal: 1, test: (e) => e.last && e.t - e.last > 180 * DAY},
  {id: "variety", ic: "🌈", text: () => "Play 3 different games", goal: 3, distinct: true, test: () => true},
  {id: "tag",     ic: "🏷️", text: q => `Play a ${q.tag} game`, goal: 1, test: (e, g, q) => g && traitsOf(g).has(q.tag)},
  {id: "acclaim", ic: "⭐", text: () => "Play a game with 90%+ positive reviews", goal: 1, test: (e, g) => g && g.review_pct >= 90},
  {id: "short",   ic: "⚡", text: () => "Play a game that usually takes under 5 h", goal: 1, test: (e, g) => g && g.median_playtime > 0 && g.median_playtime < 300},
  {id: "picked",  ic: "🐱", text: () => "Play 2 games the cat picked for you", goal: 2, test: (e) => e.picked},
  {id: "logs",    ic: "📝", text: () => "Log 4 play sessions", goal: 4, test: () => true},
  {id: "queue",   ic: "📌", text: () => "Cross a game off your play-later queue", goal: 1, test: (e) => e.q},
];
function weekQuests() {
  const ws = weekStart(), key = ymd(ws), rnd = seeded("quests" + key);
  const pool = [...QUEST_TYPES], out = [];
  while (out.length < 3 && pool.length) {
    const q = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
    const inst = {...q, key};
    if (q.id === "tag") {
      const counts = new Map();
      for (const g of LIB) for (const t of specificTags(g)) counts.set(t, (counts.get(t) || 0) + 1);
      const ok = [...counts].filter(([, c]) => c >= 3).map(x => x[0]).sort();
      if (!ok.length) continue;
      inst.tag = ok[Math.floor(rnd() * ok.length)];
    }
    if (q.id === "queue" && queue().length === 0) continue;
    out.push(inst);
  }
  const since = ws.getTime() / 1000, entries = (PREFS.played || []).filter(e => e.t >= since);
  for (const q of out) {
    const hits = entries.filter(e => q.test(e, BYID.get(e.appid), q));
    q.progress = Math.min(q.goal, q.distinct ? new Set(hits.map(e => e.appid)).size : hits.length);
    q.done = q.progress >= q.goal;
  }
  return out;
}
function checkQuests() {
  const qs = weekQuests(), D = PREFS.questsDone = PREFS.questsDone || {};
  const done = D[qs[0] ? qs[0].key : ""] = D[qs[0] ? qs[0].key : ""] || [];
  for (const q of qs) if (q.done && !done.includes(q.id)) {
    done.push(q.id); cnt("quests", 1);
    toast(`📜 Quest complete: ${q.text(q)}!`); sfx("trophy"); celebrate($("#pickBtn"), true);
    if (done.length === 3) cnt("perfectWeeks", 1);
  }
  for (const k of Object.keys(D)) if (k < ymd(new Date(Date.now() - 120 * DAY * 1000))) delete D[k];
  savePrefs(); checkTrophies();
}
function questsHTML() {
  const qs = weekQuests(); if (!qs.length) return "";
  const ws = weekStart(), left = Math.ceil((ws.getTime() / 1000 + 7 * DAY - NOW()) / DAY);
  return `<div class="quests"><div class="qhead"><h3>📜 This week's quests</h3><span class="dim">new quests in ${left} day${left === 1 ? "" : "s"} · ${cnt("quests")} done all-time</span></div>
    <div class="qlist">${qs.map(q => `<div class="quest ${q.done ? "done" : ""}"><span class="qi">${q.done ? "✅" : q.ic}</span>
      <div class="qt"><b>${esc(q.text(q))}</b><div class="qbar" title="${q.progress} of ${q.goal}"><i style="width:${q.progress / q.goal * 100}%"></i></div></div>
      <span class="qn">${q.progress}/${q.goal}</span></div>`).join("")}</div>
    <div class="hint">Quests count games you log with <b>✅ I played it!</b> (or start with Play!).</div></div>`;
}

/* ================================================================ 📅 PLAY CALENDAR + STREAKS */
function playDays() {
  const m = new Map();
  for (const e of PREFS.played || []) { const k = ymd(new Date(e.t * 1000)); if (!m.has(k)) m.set(k, []); m.get(k).push(e); }
  return m;
}
function streaks() {
  const days = playDays(); let cur = 0, best = 0, run = 0;
  const d = new Date(); d.setHours(12, 0, 0, 0);
  if (!days.has(ymd(d))) d.setDate(d.getDate() - 1);   // today isn't over yet
  for (const x = new Date(d); days.has(ymd(x)); x.setDate(x.getDate() - 1)) cur++;
  const keys = [...days.keys()].sort();
  let prev = null;
  for (const k of keys) {
    const t = new Date(k + "T12:00:00");
    run = prev && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1;
    best = Math.max(best, run); prev = t;
  }
  return {cur, best};
}
function calendarHTML() {
  const days = playDays(), weeks = 26;
  const start = weekStart(); start.setDate(start.getDate() - 7 * (weeks - 1));
  const today = ymd(new Date()), cols = [];
  let total = 0;
  for (let w = 0; w < weeks; w++) {
    const cells = [];
    for (let d = 0; d < 7; d++) {
      const day = new Date(start); day.setDate(start.getDate() + w * 7 + d);
      const k = ymd(day), list = days.get(k) || [], n = list.length;
      total += n;
      const names = [...new Set(list.map(e => (BYID.get(e.appid) || {}).name).filter(Boolean))].join(", ");
      const future = k > today;
      cells.push(`<i class="cd l${Math.min(3, n)} ${future ? "fut" : ""} ${k === today ? "today" : ""}" title="${day.toLocaleDateString(undefined, {weekday: "short", month: "short", day: "numeric"})}: ${n ? `${n} play${n === 1 ? "" : "s"}${names ? " (" + esc(names) + ")" : ""}` : "no plays"}"></i>`);
    }
    const first = new Date(start); first.setDate(start.getDate() + w * 7);
    cols.push(`<div class="cw"><span class="cm">${first.getDate() <= 7 ? first.toLocaleDateString(undefined, {month: "short"}) : ""}</span>${cells.join("")}</div>`);
  }
  const s = streaks();
  return `<div class="chartcard calcard"><div class="qhead"><h3>📅 Play calendar</h3>
      <span class="dim">🔥 ${s.cur}-day streak · best ${s.best} · ${total} play${total === 1 ? "" : "s"} in 6 months</span></div>
    <div class="cal"><div class="cdays"><span></span><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span></div>${cols.join("")}</div>
    <div class="clegend">Less <i class="cd l0"></i><i class="cd l1"></i><i class="cd l2"></i><i class="cd l3"></i> More</div></div>`;
}
const _statsTab = TABS.stats;
TABS.stats = el => {
  _statsTab(el);
  el.insertAdjacentHTML("afterbegin", questsHTML());
  const ch = el.querySelector(".charts");
  if (ch) ch.insertAdjacentHTML("beforebegin", calendarHTML());
};

/* ================================================================ ▶️ PICK UP WHERE YOU LEFT OFF */
on("banners", () => {
  const key = ymd(new Date());
  if (PREFS.resumeHidden === key) return "";
  const recent = LIB.filter(g => g.last_played && NOW() - g.last_played < 5 * DAY && !hidSet.has(g.appid) && (g.type === "game" || g.type === "unknown"))
    .sort((a, b) => b.last_played - a.last_played)[0];
  if (!recent) return "";
  return `<div class="banner info resume"><span class="gi">▶️</span><span><b>Pick up where you left off?</b> ${esc(recent.name)} <span class="dim">· played ${ago(recent.last_played)}${PREFS.notes && PREFS.notes[recent.appid] ? " · 📝 " + esc(PREFS.notes[recent.appid].slice(0, 60)) : ""}</span></span><span class="spacer"></span>
    <button class="btn small good" data-resume="${recent.appid}">${recent.installed ? "Play" : "Show"}</button><button class="linkbtn" data-resume="hide" title="Hide for today">✕</button></div>`;
});

/* ================================================================ 📋 SHARE + 🧹 UNDO */
async function copyPick(g) {
  const parts = [`🐱 The cat picked ${g.name} for me :3`];
  if (g.playtime) parts.push(`(${fmtHours(g.playtime)} played so far)`);
  const text = parts.join(" ") + `\nhttps://store.steampowered.com/app/${g.appid}/`;
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select();
    document.execCommand("copy"); ta.remove();
  }
  toast("Copied! Go show your friends :3"); sfx("pop");
}
let undoT;
function undoToast(msg, fn) {
  let el = $("#undoToast");
  if (!el) { el = document.createElement("div"); el.id = "undoToast"; el.className = "toast undo"; document.body.appendChild(el); }
  $("#toast").classList.remove("show");
  el.innerHTML = `<span>${esc(msg)}</span><button class="linkbtn">Undo</button>`;
  el.querySelector("button").onclick = () => { fn(); el.classList.remove("show"); };
  requestAnimationFrame(() => el.classList.add("show"));
  clearTimeout(undoT); undoT = setTimeout(() => el.classList.remove("show"), 6000);
}
on("hide", g => setTimeout(() => undoToast(`${g.name} won't be suggested again`, () => {
  hidSet.delete(g.appid); PREFS.hidden = [...hidSet]; savePrefs(); apply({keepGrid: true}); renderResult(); toast("Welcome back :3");
}), 0));

/* ================================================================ 🌙 TONIGHT BAR UI */
function renderTonight() {
  const t = TN(), s = season(), active = t.time !== "any" || t.moods.length || t.friends !== "any";
  $("#tonight").classList.toggle("open", !!PREFS.tonightOpen);
  if (!PREFS.tonightOpen) {
    const bits = [t.time !== "any" && TN_TIME[t.time].ic + " " + TN_TIME[t.time].name, ...t.moods.map(m => TN_MOODS[m].ic + " " + TN_MOODS[m].name),
      t.friends !== "any" && TN_FRIENDS[t.friends].ic + " " + TN_FRIENDS[t.friends].name].filter(Boolean);
    $("#tonight").innerHTML = `<button class="tonight-toggle" data-tn-open title="How long, what mood, who with? (T)"><span class="tl">🌙 Tonight</span>
      ${bits.length ? bits.map(b => `<span class="tnbit">${esc(b)}</span>`).join("") : `<span class="dim">anything goes · click to plan your night</span>`}<span class="chev">▾</span></button>
      <span class="spacer"></span>${s ? `<span class="seasonpill" title="${esc(s.tags.join(", "))} games get a small boost this month">${s.ic} ${s.name}</span>` : ""}
      ${active ? `<button class="linkbtn" data-tn-reset>reset</button>` : ""}`;
    $("#tonight").classList.toggle("active", !!active);
    return;
  }
  $("#tonight").innerHTML = `<button class="tonight-toggle" data-tn-open title="Collapse"><span class="tl">🌙 Tonight</span><span class="chev">▴</span></button>
    <div class="seg small" data-tn="time">${Object.entries(TN_TIME).map(([k, v]) => `<button data-v="${k}" class="${t.time === k ? "on" : ""}" title="${v.name}">${v.ic} ${v.name}</button>`).join("")}</div>
    <div class="tnmoods">${Object.entries(TN_MOODS).map(([k, v]) => `<button class="chip ${t.moods.includes(k) ? "on" : ""}" data-tn-mood="${k}" title="Boosts: ${esc(v.tags.join(", "))}">${v.ic} ${v.name}</button>`).join("")}</div>
    <div class="seg small" data-tn="friends">${Object.entries(TN_FRIENDS).map(([k, v]) => `<button data-v="${k}" class="${t.friends === k ? "on" : ""}">${v.ic} ${v.name}</button>`).join("")}</div>
    <span class="spacer"></span>
    ${s ? `<span class="seasonpill" title="${esc(s.tags.join(", "))} games get a small boost this month">${s.ic} ${s.name}</span>` : ""}
    ${active ? `<button class="linkbtn" data-tn-reset>reset</button>` : ""}`;
  $("#tonight").classList.toggle("active", !!active);
}
function tonightChanged(msg) {
  savePrefs(); renderTonight(); computeOdds(); renderList(); renderMixPreview(); sfx("pop");
  if (msg) toast(msg);
  if (TN().friends !== "any") cnt("partyMode", TN().friends === "solo" ? 0 : 1);
  checkTrophies();
}

/* ================================================================ more trophies */
TROPHIES.push(
  {id: "quest1",   ic: "📜", name: "Adventurer",          desc: "Complete a weekly quest",                 test: c => (c.quests || 0) >= 1},
  {id: "quest10",  ic: "🗺️", name: "Seasoned adventurer", desc: "Complete 10 weekly quests",               test: c => (c.quests || 0) >= 10},
  {id: "perfect",  ic: "🌟", name: "Perfect week",        desc: "Finish all 3 quests in one week",         test: c => (c.perfectWeeks || 0) >= 1},
  {id: "streak3",  ic: "🔥", name: "On a roll",           desc: "Play 3 days in a row",                    test: () => streaks().best >= 3},
  {id: "streak7",  ic: "☄️", name: "Unstoppable",         desc: "Play 7 days in a row",                    test: () => streaks().best >= 7},
  {id: "queue3",   ic: "📌", name: "Queue crusher",       desc: "Cross 3 games off your play-later queue", test: c => (c.queueDone || 0) >= 3},
  {id: "series",   ic: "📚", name: "In order, obviously", desc: "Play the next game in a series",          test: c => (c.seriesNext || 0) >= 1},
  {id: "party",    ic: "👯", name: "Party animal",        desc: "Plan a night with friends in the Tonight bar", test: c => (c.partyMode || 0) >= 1},
  {id: "rounded",  ic: "🎨", name: "Well-rounded",        desc: "Play games from 8 different genres or tags", test: () => new Set((PREFS.played || []).flatMap(e => { const g = BYID.get(e.appid); return g ? specificTags(g) : []; })).size >= 8},
);

/* ================================================================ wiring */
on("beforeOdds", () => { buildSeries(); buildBandit(); });
on("cleared", () => { renderQueueCount(); renderTrophyCount(); renderBanners(); });
on("chosen", g => { banditUpdate(g, "n", 1); markShown([g.appid]); });
on("pick3", list => { for (const x of list) banditUpdate(x.g, "n", 0.6); markShown(list.map(x => x.g.appid)); });
on("reroll", g => { sessNudge(g, -0.7); banditUpdate(g, "b", 1); computeOdds(); });   // so the very next pick already knows
on("duel", (w, l) => { sessNudge(w, 0.25); sessNudge(l, -0.15); learnTags(w, 0.15); });
on("logged", (g, e) => {
  sessNudge(g, 0.5);
  if (e.picked) banditUpdate(g, "a", 1);
  if (inQueue(g.appid)) { e.q = true; PREFS.queue = queue().filter(q => q.appid !== g.appid); cnt("queueDone", 1); setTimeout(() => toast(`📌 Crossed ${g.name} off your queue ✅`), 1200); renderQueueCount(); }
  const st = seriesStatus(g); if (st && st.kind === "next") cnt("seriesNext", 1);
  checkQuests();
});
on("resultActions", g => `<button class="btn ${inQueue(g.appid) ? "on" : ""}" data-act="queue" title="Save it for later (Q)">📌 ${inQueue(g.appid) ? "Queued" : "Play later"}</button>
  <button class="btn ghost" data-act="share" title="Copy to clipboard">📋 Share</button>`);
on("action", (a, g) => { if (a === "queue") toggleQueue(g); if (a === "share") copyPick(g); });
on("key", e => {
  if (e.key.toLowerCase() === "q" && current && view === "game") toggleQueue(current);
  if (e.key.toLowerCase() === "t") { PREFS.tonightOpen = !PREFS.tonightOpen; savePrefs(); renderTonight(); $("#tonight").scrollIntoView({block: "nearest", behavior: "smooth"}); }
});

// DOM that has to exist before app.js binds the tabs in init()
(() => {
  $(".stage-top").insertAdjacentHTML("afterend", `<div class="tonight" id="tonight"></div>`);
  $('[data-tab="history"]').insertAdjacentHTML("beforebegin", `<button class="tab" data-tab="queue">📌 Play later<span class="n" id="tQueue"></span></button>`);
  $(".keys").insertAdjacentHTML("beforeend", `<span class="kbd2">Q</span><span>Add / remove from your play-later queue</span><span class="kbd2">T</span><span>Open the Tonight bar</span>`);
})();

on("init", () => {
  TN(); renderTonight(); renderQueueCount();
  $("#tonight").addEventListener("click", e => {
    const t = TN();
    const sb = e.target.closest("[data-tn] button");
    if (sb) {
      const which = sb.parentElement.dataset.tn; t[which] = sb.dataset.v;
      const lab = which === "time" ? TN_TIME[sb.dataset.v] : TN_FRIENDS[sb.dataset.v];
      return tonightChanged(sb.dataset.v === "any" ? null : `🌙 Tonight: ${lab.ic} ${lab.name}`);
    }
    const mb = e.target.closest("[data-tn-mood]");
    if (mb) {
      const m = mb.dataset.tnMood;
      t.moods = t.moods.includes(m) ? t.moods.filter(x => x !== m) : [...t.moods, m];
      return tonightChanged(t.moods.includes(m) ? `${TN_MOODS[m].ic} Feeling ${TN_MOODS[m].name.toLowerCase()}!` : null);
    }
    if (e.target.closest("[data-tn-open]")) { PREFS.tonightOpen = !PREFS.tonightOpen; savePrefs(); return renderTonight(); }
    if (e.target.closest("[data-tn-reset]")) { PREFS.tonight = {time: "any", moods: [], friends: "any"}; tonightChanged("🌙 Tonight reset"); }
  });
  $("#list").addEventListener("click", e => {
    const u = e.target.closest("[data-unqueue]");
    if (u) { e.stopPropagation(); const g = BYID.get(+u.dataset.unqueue); if (g) toggleQueue(g); return; }
    if (e.target.id === "pickQueue") {
      e.stopPropagation();
      const ids = new Set(queue().map(q => q.appid));
      if (![...ids].some(id => POOL.some(g => g.appid === id))) return toast("None of your queued games match the current filters :(");
      $("#main").scrollTo({top: 0, behavior: "smooth"});
      pick({filter: g => ids.has(g.appid)});
    }
  }, true);
  // which of the 3 choices you took is a strong "right now" signal
  $("#result").addEventListener("click", e => {
    const sl = e.target.closest(".sl"); if (!sl || view !== "shortlist") return;
    const id = +sl.dataset.id;
    for (const x of shortlist) {
      if (x.g.appid === id) { sessNudge(x.g, 0.6); banditUpdate(x.g, "a", 0.5); }
      else { sessNudge(x.g, -0.35); banditUpdate(x.g, "b", 0.25); }
    }
    savePrefs();
  }, true);
  document.addEventListener("click", e => {
    const r = e.target.closest("[data-resume]"); if (r) {
      if (r.dataset.resume === "hide") { PREFS.resumeHidden = ymd(new Date()); savePrefs(); return renderBanners(); }
      const g = BYID.get(+r.dataset.resume); if (!g) return;
      if (g.installed) { emit("played", g, "run"); steam("run", g); toast(`Launching ${g.name}… have fun! :3`); }
      else { show(g); $("#main").scrollTo({top: 0, behavior: "smooth"}); }
    }
    const sx = e.target.closest("[data-series-go]");
    if (sx && current && +sx.dataset.seriesGo !== current.appid) { const g = BYID.get(+sx.dataset.seriesGo); if (g) show(g); }
  });
  computeOdds(); renderBanners(); renderList();
  checkQuests();
});
