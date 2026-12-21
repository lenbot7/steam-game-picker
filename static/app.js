"use strict";
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const NOW = () => Date.now() / 1000;
/* tiny event bus so fx.js / extras.js can plug in */
const BUS = {};
function on(name, fn) { (BUS[name] = BUS[name] || []).push(fn); }
function emit(name, ...a) { for (const f of BUS[name] || []) { try { f(...a); } catch (e) { console.error(name, e); } } }
function hookHTML(name, ...a) { return (BUS[name] || []).map(f => { try { return f(...a) || ""; } catch (e) { console.error(name, e); return ""; } }).join(""); }
function guard(name, ...a) { return (BUS[name] || []).every(f => f(...a) !== false); }
const TABS = {};
const SCORE_HOOKS = [];   // extra factors: fn(g, add, explain)
const FILTER_HOOKS = [];  // extra filters: fn(g, skip) -> false to drop the game
let FACTOR_GAIN = () => 1;   // per-factor gain (auto-tune in brain.js replaces this)
let ODDS_BETA = () => 1;     // overall confidence (calibration in brain2.js replaces this)
const DAY = 86400;
const clone = o => JSON.parse(JSON.stringify(o));

async function api(path, body) {
  const opt = body === undefined ? {} : {method:"POST", headers:{"Content-Type":"application/json","X-Picker":"1"}, body:JSON.stringify(body)};
  const r = await fetch(path, opt);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.statusText);
  return j;
}

/* ============================================================ the odds engine
   Every game in the hat gets a weight = product of factors, each raised to the
   strength you set in the mixer:   w = Π fᵢ ^ (sliderᵢ / 100)
   Chaos then flattens the weights and mixes in a slice of pure randomness, so
   every game always keeps at least a small chance:
   p = (1 − φ) · w^(1−0.6c) / Σ  +  φ / N
   …and finally no single game may hold more than max(15%, 2/N) of the hat.
   On top of your explicit votes it learns quietly: a taste profile (🧠), tag
   momentum from skips & plays, and when you tend to play what (⏰).             */
const LV = {"-3":"Rarely pls", "-2":"Less", "-1":"A bit less", "0":"Neutral", "1":"A bit more", "2":"More pls", "3":"LOVE <3"};
const FACTORS = [
  {k:"votes",      ic:"💖", name:"Your votes",     desc:"Games, tags & genres you voted on", max:200},
  {k:"taste",      ic:"🧠", name:"For you",        desc:"Learned from what you play, love & skip", max:200},
  {k:"mood",       ic:"⏰", name:"Right now",      desc:"What you usually play at this time", max:200},
  {k:"backlog",    ic:"📚", name:"Backlog",        desc:"Games you've barely touched", max:200},
  {k:"rediscover", ic:"🕰️", name:"Rediscover",     desc:"Games you haven't played in ages", max:200},
  {k:"quality",    ic:"⭐", name:"Quality",        desc:"Well-reviewed games", max:200},
  {k:"quick",      ic:"⚡", name:"Quick sessions", desc:"Games that don't take long", max:200},
  {k:"streak",     ic:"🔥", name:"Hot streak",     desc:"What you've been playing lately", max:200},
  {k:"ready",      ic:"📦", name:"Ready to play",  desc:"Installed games, no waiting", max:200},
  {k:"variety",    ic:"🌈", name:"Variety",        desc:"Cool down games (and lookalikes) you were just shown", max:200},
  {k:"chaos",      ic:"🎲", name:"Chaos",          desc:"Gives long shots a real chance", max:100},
];
const VIBES = {
  balanced:  {name:"✨ Balanced",        m:{taste:60, mood:40, ready:25, votes:100, backlog:35,  rediscover:20,  quality:30,  quick:0,   streak:0,   variety:60, chaos:20}},
  backlog:   {name:"📚 Backlog buster",  m:{taste:50, mood:20, ready:20, votes:80,  backlog:130, rediscover:0,   quality:40,  quick:10,  streak:0,   variety:70, chaos:15}},
  comfort:   {name:"🧸 Comfort picks",   m:{taste:90, mood:60, ready:60, votes:150, backlog:0,   rediscover:0,   quality:20,  quick:0,   streak:110, variety:30, chaos:10}},
  gems:      {name:"💎 Hidden gems",     m:{taste:80, mood:20, ready:10, votes:80,  backlog:70,  rediscover:20,  quality:130, quick:0,   streak:0,   variety:60, chaos:15}},
  nostalgia: {name:"🕰️ Nostalgia trip",  m:{taste:40, mood:30, ready:20, votes:100, backlog:0,   rediscover:140, quality:20,  quick:0,   streak:0,   variety:60, chaos:20}},
  quick:     {name:"⚡ Quick session",   m:{taste:50, mood:50, ready:80, votes:100, backlog:20,  rediscover:10,  quality:30,  quick:140, streak:0,   variety:60, chaos:20}},
  chaos:     {name:"🎲 Pure chaos",      m:{taste:0, mood:0, ready:0, votes:30,  backlog:0,   rediscover:0,   quality:0,   quick:0,   streak:0,   variety:40, chaos:100}},
};
const GENERIC_TAGS = new Set(["Singleplayer","Single-player","Multiplayer","Indie","Action","Adventure","Casual","Great Soundtrack","Atmospheric","2D","3D","Free to Play","Early Access","Classic"]);

/* ------------------------------------------------------------ shared helpers */
const decay = (t, halfLifeDays) => 0.5 ** ((NOW() - t) / (halfLifeDays * DAY));
function skipLevel(appid) {
  const s = PREFS.signals[appid];
  return s ? s.n * decay(s.t, 21) : 0;   // fades with a 3-week half-life
}
// the tags that actually describe a game (genres + its top specific tags)
function tagSet(g) {
  const k = g.tags.length * 100 + g.genres.length;
  if (!g._ts || g._tsk !== k) { g._ts = new Set([...g.genres, ...g.tags.filter(t => !GENERIC_TAGS.has(t)).slice(0, 8)]); g._tsk = k; }
  return g._ts;
}
function jaccard(a, b) {
  const A = tagSet(a), B = tagSet(b); if (!A.size || !B.size) return 0;
  let n = 0; for (const t of A) if (B.has(t)) n++;
  return n / (A.size + B.size - n);
}
// unit-length tag vectors with IDF weighting: rare tags say more about a game than common ones
let IDF = new Map(), PAIR_IDF = new Map(), IDF_VER = 0, IDF_KEY = "";
// combos: pairs of a game's top specific tags ("Co-op + Horror"). Liking a combo is
// different from liking either tag alone, so the taste model sees pairs too.
const topSpecific = g => g.tags.filter(t => !GENERIC_TAGS.has(t)).slice(0, 5);
function pairsOf(g) {
  const t = topSpecific(g), out = [];
  for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) out.push([[t[i], t[j]].sort().join(" + "), i, j]);
  return out;
}
function buildIDF(key) {
  const df = new Map(), pdf = new Map();
  for (const g of LIB) {
    for (const t of new Set([...g.tags.slice(0, 12), ...g.genres])) df.set(t, (df.get(t) || 0) + 1);
    for (const [p] of pairsOf(g)) pdf.set(p, (pdf.get(p) || 0) + 1);
  }
  IDF = new Map([...df].map(([t, d]) => [t, Math.log((LIB.length + 1) / (d + 1)) + 0.5]));
  // a combo only one game has can't teach anything about other games: need 2+
  PAIR_IDF = new Map([...pdf].filter(([, d]) => d >= 2).map(([p, d]) => [p, Math.min(3, Math.log((LIB.length + 1) / (d + 1)) + 0.5)]));
  IDF_VER++; IDF_KEY = key;
}
function vec(g) {
  const k = `${g.tags.length}/${g.genres.length}/${IDF_VER}`;
  if (g._v && g._vk === k) return g._v;
  const v = new Map();
  g.tags.slice(0, 12).forEach((t, i) => v.set(t, (GENERIC_TAGS.has(t) ? 0.3 : 1) / (1 + 0.12 * i) * (IDF.get(t) || 1)));
  g.genres.forEach(t => v.set(t, Math.max(v.get(t) || 0, 0.7 * (IDF.get(t) || 1))));
  for (const [p, i, j] of pairsOf(g)) { const w = PAIR_IDF.get(p); if (w) v.set(p, 0.5 * w / Math.sqrt((1 + 0.12 * i) * (1 + 0.12 * j))); }
  let n = 0; for (const x of v.values()) n += x * x; n = Math.sqrt(n) || 1;
  for (const [t, x] of v) v.set(t, x / n);
  g._v = v; g._vk = k; return v;
}
function dot(a, b) {
  if (a.size > b.size) [a, b] = [b, a];
  let s = 0; for (const [t, x] of a) { const y = b.get(t); if (y) s += x * y; }
  return s;
}

/* ------------------------------------------------------------ 🧠 learned taste
   Every game you've put time into, voted on, favorited, logged as played (or
   kept skipping) adds its tag vector to a taste profile, weighted by how much you
   like it. A game's score is its cosine similarity to that profile, *leaving its
   own contribution out*, so a game can't vote for itself. Scores are standardised
   across the library and turned into a multiplier of about ×0.35 to ×2.6.          */
let TASTE = null, TASTE_KEY = "";
function likeWeight(g, plays) {
  let w = 0;
  const h = g.playtime / 60;
  // recent play counts up to double, fading over ~6 weeks, so taste follows your current phase
  const since = g.last_played ? (NOW() - g.last_played) / DAY : 1e4;
  if (h > 0.5) w += Math.min(4, Math.log2(1 + h)) * (1 + Math.exp(-since / 45));
  if (g.playtime_2wks) w += 0.5 * Math.log2(1 + g.playtime_2wks / 60);
  w += 1.5 * (PREFS.votes.games[g.appid] || 0);
  if (favSet.has(g.appid)) w += 2.5;
  w += 1.2 * Math.min(3, plays.get(g.appid) || 0);
  if (PREFS.learn) w -= 0.6 * skipLevel(g.appid);
  return w;
}
function buildTaste() {
  const meta = LIB.reduce((s, g) => s + g.tags.length + g.genres.length, 0);
  const played = PREFS.played || [];
  const key = [LIB.length, meta, JSON.stringify(PREFS.votes.games), PREFS.favorites.length, played.length, played[0] && played[0].t,
    JSON.stringify(PREFS.signals).length, PREFS.learn, Math.floor(NOW() / DAY)].join("|");
  if (key === TASTE_KEY) return TASTE;
  TASTE_KEY = key;
  const ik = LIB.length + "|" + meta; if (ik !== IDF_KEY) buildIDF(ik);
  const plays = new Map();
  for (const p of played) plays.set(p.appid, (plays.get(p.appid) || 0) + decay(p.t, 60));
  const P = new Map(), W = new Map(); let pos = 0;
  for (const g of LIB) {
    if (!g.tags.length && !g.genres.length) continue;
    const w = likeWeight(g, plays);
    if (Math.abs(w) < 0.05) continue;
    W.set(g.appid, w); if (w > 0) pos += w;
    for (const [t, x] of vec(g)) P.set(t, (P.get(t) || 0) + w * x);
  }
  if (pos < 4) return (TASTE = null);   // not enough to go on yet: stay neutral
  let n2 = 0; for (const x of P.values()) n2 += x * x;
  const liked = [...W].filter(([, w]) => w >= 2).sort((a, b) => b[1] - a[1]).slice(0, 30).map(([id]) => BYID.get(id));
  TASTE = {P, n2, W, liked, mean: 0, sd: 1};
  const sims = LIB.filter(g => g.tags.length || g.genres.length).map(tasteSim);
  if (sims.length > 3) {
    const mean = sims.reduce((a, b) => a + b, 0) / sims.length;
    TASTE.mean = mean; TASTE.sd = Math.sqrt(sims.reduce((a, b) => a + (b - mean) ** 2, 0) / sims.length) || 1;
  }
  return TASTE;
}
function tasteSim(g) {
  const T = TASTE, v = vec(g), w = T.W.get(g.appid) || 0;
  const vp = dot(v, T.P);
  const den2 = T.n2 - 2 * w * vp + w * w;   // |P − w·v|², since |v| = 1
  return den2 > 1e-9 ? (vp - w) / Math.sqrt(den2) : 0;
}
function tasteFactor(g, explain) {
  const T = TASTE; if (!T || (!g.tags.length && !g.genres.length)) return null;
  const z = clamp((tasteSim(g) - T.mean) / T.sd, -2.5, 2.5);
  const mult = 2 ** (0.55 * z);
  if (!explain) return {mult};
  const v = vec(g);
  const tags = [...v].map(([t, x]) => [t, x * (T.P.get(t) || 0)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]);
  let best = null, bs = 0.3;
  for (const h of T.liked) if (h && h.appid !== g.appid) { const s = dot(v, vec(h)); if (s > bs) { bs = s; best = h; } }
  const label = z > 0.3 ? (best ? `A lot like ${best.name}` : `Your kind of game`) + (tags.length ? ` · ${tags.join(", ")}` : "")
    : z < -0.3 ? "Not really your usual thing" : "About your average taste";
  return {mult, label};
}

/* ------------------------------------------------------------ tag momentum
   Skipping a game nudges its tags down a little, playing one nudges them up.
   These fade with a 30-day half-life, so a phase passes on its own.        */
function learnTags(g, amt) {
  if (!PREFS.learn || !g) return;
  const S = PREFS.tagSig = PREFS.tagSig || {};
  for (const t of [...tagSet(g)].filter(t => !GENERIC_TAGS.has(t)).slice(0, 6)) {
    const o = S[t];
    S[t] = {v: clamp((o ? o.v * decay(o.t, 30) : 0) + amt, -3, 3), t: Math.floor(NOW())};
  }
  for (const [t, o] of Object.entries(S)) if (Math.abs(o.v * decay(o.t, 30)) < 0.05) delete S[t];
}
function tagMomentum(g) {
  const S = PREFS.tagSig; if (!S || !PREFS.learn) return null;
  const hits = [];
  for (const t of tagSet(g)) { const o = S[t]; if (o) { const v = o.v * decay(o.t, 30); if (Math.abs(v) > 0.1) hits.push([t, v]); } }
  if (!hits.length) return null;
  const s = clamp(hits.reduce((a, h) => a + h[1], 0) / Math.sqrt(hits.length), -2, 2);
  hits.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const top = hits.filter(h => Math.sign(h[1]) === Math.sign(s)).slice(0, 2).map(h => h[0]).join(" & ");
  return {mult: 2 ** (0.45 * s), label: s > 0 ? `You've been into ${top} lately` : `You keep skipping ${top}`};
}

/* ------------------------------------------------------------ ⏰ right now
   Learns which kinds of games you play at this time of day (and on weekdays vs
   weekends) from your "I played it!" log. Each logged play counts more the closer
   it was to the current hour; the factor is how much more often each tag shows up
   now than usual (smoothed), so it stays neutral until there's real data.        */
let MOOD = null, MOOD_KEY = "";
const timeWord = (h, wk) => (h < 5 ? "late at night" : h < 12 ? "in the morning" : h < 17 ? "in the afternoon" : h < 22 ? "in the evening" : "late at night") + (wk ? " on weekends" : "");
function buildMood() {
  const log = (PREFS.played || []).filter(p => BYID.has(p.appid));
  const d = new Date(), hr = d.getHours() + d.getMinutes() / 60, wk = d.getDay() % 6 === 0;
  const key = `${log.length}|${log[0] && log[0].t}|${Math.floor(hr * 2)}|${wk}|${LIB.length}`;
  if (key === MOOD_KEY) return MOOD;
  MOOD_KEY = key;
  if (log.length < 6) return (MOOD = null);
  const now = new Map(), all = new Map(); let K = 0;
  for (const p of log) {
    const pd = new Date(p.t * 1000), ph = pd.getHours() + pd.getMinutes() / 60;
    let dh = Math.abs(ph - hr); dh = Math.min(dh, 24 - dh);
    const k = Math.exp(-(dh * dh) / 12.5) * ((pd.getDay() % 6 === 0) === wk ? 1 : 0.5);
    K += k;
    for (const t of tagSet(BYID.get(p.appid))) { now.set(t, (now.get(t) || 0) + k); all.set(t, (all.get(t) || 0) + 1); }
  }
  if (K < 1.5) return (MOOD = null);
  const lift = new Map();
  for (const [t, c] of all) lift.set(t, ((now.get(t) || 0) + 0.7) / (K * c / log.length + 0.7));
  return (MOOD = {lift, word: timeWord(d.getHours(), wk)});
}
function moodFactor(g) {
  const M = MOOD; if (!M) return null;
  let s = 0, n = 0, best = null, bl = 0;
  for (const t of tagSet(g)) {
    const l = M.lift.get(t); if (!l) continue;
    const ll = Math.log(l); s += ll; n++;
    if (Math.abs(ll) > Math.abs(bl)) { bl = ll; best = t; }
  }
  if (!n) return null;
  const mult = clamp(Math.exp(s / Math.sqrt(n)), 0.6, 1.8);
  return {mult, label: mult >= 1 ? `You often play ${best} ${M.word}` : `Not your usual pick ${M.word}`};
}

/* ------------------------------------------------------------ 🌈 variety, part 2
   Besides cooling down the exact games you were just shown, games that are very
   *similar* to them cool down a bit too (fades over a few hours).             */
let RECENT = [];
function refreshRecent() {
  const cut = NOW() - 12 * 3600;
  RECENT = Object.entries(PREFS.seen).filter(([, t]) => t > cut).sort((a, b) => b[1] - a[1]).slice(0, 6)
    .map(([id, t]) => ({g: BYID.get(+id), t})).filter(x => x.g);
}
function similarToRecent(g) {
  let best = null, bv = 0;
  for (const r of RECENT) {
    if (r.g.appid === g.appid) continue;
    const v = jaccard(g, r.g) * 0.5 ** ((NOW() - r.t) / (4 * 3600));
    if (v > bv) { bv = v; best = r; }
  }
  return bv > 0.2 ? {mult: 1 - 0.55 * bv, label: `Similar to ${best.g.name}, shown ${ago(best.t)}`} : null;
}

/* ------------------------------------------------------------ votes on tags/genres/features/labels */
function affinity(g) {
  const V = PREFS.votes, hits = [];
  g.tags.forEach((t, i) => { const v = V.tags[t]; if (v) hits.push([t, v / (1 + 0.1 * i)]); });
  g.genres.forEach(t => { const v = V.genres[t]; if (v) hits.push([t, v * 0.9]); });
  g.categories.forEach(t => { const v = V.cats[t]; if (v) hits.push([t, v * 0.7]); });
  (g.labels || []).forEach(t => { const v = (V.labels || {})[t]; if (v) hits.push([t, v]); });
  if (!hits.length) return null;
  const S = clamp(hits.reduce((s, h) => s + h[1], 0) / Math.sqrt(hits.length), -3, 3);
  hits.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  return {mult: 2 ** (0.8 * S), label: hits.slice(0, 3).map(([t, v]) => (v > 0 ? "♥ " : "✕ ") + t).join("  ")};
}

/* ------------------------------------------------------------ the score */
function score(g, explain, ignoreSeen) {
  const m = PREFS.mix, parts = [];
  let w = 1;
  const add = (k, f, label) => {
    const s = (m[k] || 0) / 100 * FACTOR_GAIN(k);
    if (!s || !f || f === 1) return;
    const x = f ** s; w *= x;
    if (explain) parts.push({k, label, x, f, s});
  };
  const L = PREFS.votes.games[g.appid] || 0;
  if (L) add("votes", 2 ** L, `You said “${LV[L]}”`);
  if (favSet.has(g.appid)) add("votes", 1.6, "A favorite ★");
  const af = affinity(g); if (af) add("votes", af.mult, af.label);
  if (PREFS.learn) { const sk = skipLevel(g.appid); if (sk > 0.05) add("votes", 0.7 ** sk, sk >= 1.5 ? "You skipped it a few times" : "You skipped it recently"); }

  const tf = tasteFactor(g, explain); if (tf) add("taste", tf.mult, tf.label);
  const tm = tagMomentum(g); if (tm) add("taste", tm.mult, tm.label);
  const mf = moodFactor(g); if (mf) add("mood", mf.mult, mf.label);

  // backlog: fewer hours = more backlog-y. If we know how long the game usually takes,
  // tell "probably finished" apart from "started it and wandered off"
  const h = g.playtime / 60;
  const days = g.last_played ? (NOW() - g.last_played) / DAY : null;
  add("backlog", Math.min(3, 3 / (1 + h) ** 0.6), h === 0 ? "Never played" : h < 2 ? `Barely played (${fmtHours(g.playtime)})` : `Already ${fmtHours(g.playtime)} in`);
  if (g.median_playtime && g.playtime) {
    const r = g.playtime / g.median_playtime;
    if (r >= 1.2) add("backlog", 0.55, `Past the usual ${fmtHours(g.median_playtime)}: probably beaten`);
    else if (r < 0.5 && days != null && days > 45) add("backlog", 1.7, `Unfinished business (${Math.round(r * 100)}% of a usual run)`);
  }
  if (days != null) add("rediscover", clamp(Math.log10(1 + days) / 1.4, 0.25, 2.5), `Last played ${ago(g.last_played)}`);

  // quality: a Bayesian average pulls games with few reviews toward a typical 75%
  if (g.review_pct != null) {
    const n = g.review_count || 0, bayes = (g.review_pct * n + 75 * 25) / (n + 25);
    add("quality", clamp(2 ** ((bayes - 75) / 9), 0.2, 5), `${g.review_pct}% positive` + (n ? ` (${n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + "k" : n} reviews)` : ""));
  } else add("quality", 0.8, "No review info");
  if (g.median_playtime) add("quick", clamp(2 ** ((300 - g.median_playtime) / 300), 0.15, 2.5), `Usually ~${fmtHours(g.median_playtime)}`);
  else add("quick", 0.8, "Unknown length");
  if (days != null) add("streak", 1 + 4 * Math.exp(-days / 10) + Math.min(3, g.playtime_2wks / 120), `Played ${ago(g.last_played)}`);
  else add("streak", 0.5, "Not played lately");
  if (g.installed) add("ready", 1.5, "Installed, ready to go");

  for (const h of SCORE_HOOKS) { try { h(g, add, explain); } catch (e) { console.error("score hook", e); } }
  const seen = PREFS.seen[g.appid];
  if (seen && !ignoreSeen) add("variety", 1 - 0.95 * Math.exp(-((NOW() - seen) / 3600) / 30), `Shown ${ago(seen)}`);
  const sr = similarToRecent(g); if (sr) add("variety", sr.mult, sr.label);
  return {w, parts};
}

/* ------------------------------------------------------------ odds */
let ODDS = new Map(), EFF = 0, ODDS_PHI = 0, BALANCE = {tau: 1, raw: 0, target: 0};
/* auto-balance: when lots of boosts stack up, a handful of games can end up with
   almost all the odds. If the "effective" pool (1/Σp²) would drop below a floor
   (6% of the hat, at least 5 games), the weights are tempered, w^τ with τ < 1,
   just enough to reach the floor. Ranking stays exactly the same.               */
function computeOdds() {
  ODDS = new Map(); EFF = 0; BALANCE = {tau: 1, raw: 0, target: 0};
  const N = POOL.length; if (!N) return;
  refreshRecent(); buildTaste(); buildMood(); emit("beforeOdds");
  const c = (PREFS.mix.chaos || 0) / 100, flat = (1 - 0.6 * c) * ODDS_BETA(), phi = 0.03 + 0.5 * c;
  const lw = POOL.map(g => Math.log(Math.max(score(g).w, 1e-12)) * flat);
  let mx = -Infinity; for (const l of lw) if (l > mx) mx = l;
  const effAt = tau => { let s1 = 0, s2 = 0; for (const l of lw) { const e = Math.exp(tau * (l - mx)); s1 += e; s2 += e * e; } return s1 * s1 / s2; };
  const raw = effAt(1), target = Math.min(0.6 * N, Math.max(5, 0.06 * N));
  let tau = 1;
  if (PREFS.autobalance !== false && raw < target) {
    let lo = 0, hi = 1;
    for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (effAt(mid) < target) hi = mid; else lo = mid; }
    tau = lo;
  }
  BALANCE = {tau, raw, target};
  ODDS_PHI = phi;
  const ws = lw.map(l => Math.exp(tau * (l - mx)));
  const tot = ws.reduce((a, b) => a + b, 0);
  const ps = ws.map(w => (1 - phi) * w / tot + phi / N);
  // fairness cap: no single game may hog the hat. Anything over the cap is handed
  // back to the others in proportion to their odds (water-filling).
  const cap = Math.max(0.15, 2 / N);
  for (let it = 0; it < 20; it++) {
    let over = 0, free = 0;
    ps.forEach(p => { if (p > cap) over += p - cap; else free += p; });
    if (over < 1e-12 || free <= 0) break;
    for (let i = 0; i < N; i++) ps[i] = ps[i] > cap ? cap : ps[i] * (1 + over / free);
  }
  let sq = 0;
  POOL.forEach((g, i) => { ODDS.set(g.appid, ps[i]); sq += ps[i] * ps[i]; });
  EFF = 1 / sq;   // "effective" number of games you're really choosing between
}
// weighted sampling without replacement. With `diverse`, every pick makes similar
// games less likely for the rest, so "3 choices" and showdowns aren't 3 roguelikes
function sample(n, filter, diverse = 0) {
  const items = (filter ? POOL.filter(filter) : POOL).map(g => [g, ODDS.get(g.appid) || 0]), out = [];
  while (out.length < n && items.length) {
    let r = Math.random() * items.reduce((s, x) => s + x[1], 0), i = 0;
    for (; i < items.length - 1; i++) { r -= items[i][1]; if (r <= 0) break; }
    const g = items.splice(i, 1)[0][0];
    out.push(g);
    if (diverse) for (const it of items) it[1] *= Math.exp(-4 * diverse * jaccard(g, it[0]));
  }
  return out;
}

/* ------------------------------------------------------------ what the cat has learned (for the Taste tab) */
function learnedSummary() {
  const T = buildTaste(), out = {likes: [], dislikes: [], combos: [], momentum: []};
  if (T) {
    const ranked = [...T.P].filter(([t]) => !GENERIC_TAGS.has(t) && !t.includes(" + ")).sort((a, b) => b[1] - a[1]);
    out.likes = ranked.slice(0, 10).filter(x => x[1] > 0).map(x => x[0]);
    out.dislikes = ranked.slice(-5).filter(x => x[1] < 0).reverse().map(x => x[0]);
    out.combos = [...T.P].filter(([t, x]) => t.includes(" + ") && x > 0).sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0]);
  }
  for (const [t, o] of Object.entries(PREFS.tagSig || {})) { const v = o.v * decay(o.t, 30); if (Math.abs(v) > 0.2) out.momentum.push([t, v]); }
  out.momentum.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  return out;
}

/* ============================================================ state */
const DEFAULT_FILTERS = {
  source:"all", q:"", types:["game","unknown"], playMin:null, playMax:null, last:"any",
  tags:{}, genres:{}, cats:{}, cols:{}, labels:{}, modes:{tags:"all", genres:"any", cats:"all"},
  revMin:0, revCount:null, yearMin:null, yearMax:null, length:"any", sizeMax:null,
  favOnly:false, readyOnly:false, freeOnly:false, showHidden:false,
};
let LIB = [], BYID = new Map(), STATUS = {};
let PREFS = {favorites:[], hidden:[], history:[], presets:{}, sort:"odds",
  votes:{games:{}, tags:{}, genres:{}, cats:{}, labels:{}}, signals:{}, seen:{}, learn:true,
  vibe:"balanced", mix:clone(VIBES.balanced.m), vibes:{}};
let F = clone(DEFAULT_FILTERS);
let POOL = [];
let favSet = new Set(), hidSet = new Set();
let current = null, currentP = null, view = "empty", shortlist = [];
let tab = "matches", gridLimit = 120;
const expanded = {tags:false, cats:false};
const groupSearch = {tags:"", cats:""};
let spinning = false;

/* ============================================================ helpers */
function fmtHours(min) {
  if (!min) return "never played";
  if (min < 60) return `${min} min`;
  const h = min / 60;
  return `${h < 10 ? h.toFixed(1) : Math.round(h).toLocaleString()} h`;
}
function ago(ts) {
  if (!ts) return "never";
  const d = (NOW() - ts) / DAY;
  if (d < 1 / 24) return "just now";
  if (d < 1) return `${Math.floor(d * 24)} h ago`;
  if (d < 2) return "yesterday";
  if (d < 30) return `${Math.floor(d)} days ago`;
  if (d < 365) return `${Math.floor(d / 30)} mo ago`;
  const y = d / 365;
  return `${y < 2 ? "over a year" : Math.floor(y) + " years"} ago`;
}
const pct = p => p >= 0.1 ? (p * 100).toFixed(0) + "%" : p >= 0.01 ? (p * 100).toFixed(1) + "%" : (p * 100).toFixed(2) + "%";
const mult = x => x >= 10 ? "×" + Math.round(x) : x >= 1 ? "×" + x.toFixed(1) : "×" + x.toFixed(2);
function fmtSize(b) { return b ? (b / 1024 ** 3 >= 10 ? Math.round(b / 1024 ** 3) : (b / 1024 ** 3).toFixed(1)) + " GB" : ""; }
function thumbColors(id) {
  const i = id % 14, j = (i + 2 + (Math.floor(id / 14) % 4)) % 14;
  return `--c1:var(--ctp-${ACCENTS[i]});--c2:var(--ctp-${ACCENTS[j]})`;
}
function thumb(g, cls = "") {
  return `<div class="thumb ${cls}" style="${thumbColors(g.appid)}"><span class="ph">${esc(g.name)}</span>${STATUS.demo ? "" : `<img loading="lazy" src="/img/${g.appid}" alt="">`}</div>`;
}
document.addEventListener("error", e => { if (e.target.tagName === "IMG") e.target.remove(); }, true);

let toastT;
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2400);
}
function sparkles(el) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !el) return;
  const r = el.getBoundingClientRect(), bits = ["✨","💖","⭐","🌸","💫","♡"];
  for (let i = 0; i < 18; i++) {
    const s = document.createElement("span");
    s.className = "spark"; s.textContent = bits[i % bits.length];
    const a = Math.random() * Math.PI * 2, d = 80 + Math.random() * 160;
    s.style.left = r.left + r.width * (0.2 + Math.random() * 0.6) + "px";
    s.style.top = r.top + r.height * (0.3 + Math.random() * 0.4) + "px";
    s.style.setProperty("--dx", Math.cos(a) * d + "px"); s.style.setProperty("--dy", Math.sin(a) * d - 40 + "px");
    s.style.setProperty("--rot", (Math.random() * 360 - 180) + "deg");
    document.body.appendChild(s); setTimeout(() => s.remove(), 1000);
  }
}
let saveT;
function savePrefs() {
  PREFS.filters = F;
  clearTimeout(saveT);
  saveT = setTimeout(() => api("/api/prefs", PREFS).catch(() => {}), 400);
}
function askName(title, value = "") {
  return new Promise(res => {
    const d = $("#nameDlg"); $("#nameTitle").textContent = title; $("#nameInput").value = value;
    d.addEventListener("close", () => res(d.returnValue === "ok" ? $("#nameInput").value.trim() : ""), {once: true});
    d.returnValue = "";
    $("#nameInput").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); if ($("#nameInput").value.trim()) d.close("ok"); } };
    d.showModal();
  });
}

/* ============================================================ filtering */
function baseMatch(g) {
  if (F.source === "installed" && !g.installed) return false;
  if (F.source === "notinstalled" && g.installed) return false;
  if (!F.showHidden && hidSet.has(g.appid)) return false;
  return true;
}
function triOk(values, sel, mode) {
  const inc = [], exc = [];
  for (const [k, v] of Object.entries(sel)) (v > 0 ? inc : exc).push(k);
  if (exc.some(x => values.includes(x))) return false;
  if (!inc.length) return true;
  return mode === "all" ? inc.every(x => values.includes(x)) : inc.some(x => values.includes(x));
}
const LENGTHS = {any:null, short:[0, 300], medium:[300, 1200], long:[1200, Infinity]};
function matches(g, skip) {
  if (!baseMatch(g)) return false;
  if (skip !== "types" && F.types.length && !F.types.includes(g.type)) return false;
  if (F.q && !g.name.toLowerCase().includes(F.q.toLowerCase())) return false;
  const h = g.playtime / 60;
  if (F.playMax === 0 && g.playtime > 0) return false;
  if (F.playMax && h >= F.playMax) return false;
  if (F.playMin && h < F.playMin) return false;
  const since = g.last_played ? (NOW() - g.last_played) / DAY : Infinity;
  switch (F.last) {
    case "never": if (g.last_played || g.playtime) return false; break;
    case "week": if (since > 7) return false; break;
    case "month": if (since > 30) return false; break;
    case "not30": if (since < 30) return false; break;
    case "not180": if (since < 180) return false; break;
    case "not365": if (since < 365) return false; break;
  }
  if (skip !== "tags" && !triOk(g.tags, F.tags, F.modes.tags)) return false;
  if (skip !== "genres" && !triOk(g.genres, F.genres, F.modes.genres)) return false;
  if (skip !== "cats" && !triOk(g.categories, F.cats, F.modes.cats)) return false;
  if (skip !== "cols" && !triOk(g.collections, F.cols, "any")) return false;
  if (skip !== "labels" && !triOk(g.labels || [], F.labels || {}, "any")) return false;
  if (F.revMin && (g.review_pct == null || g.review_pct < F.revMin)) return false;
  if (F.revCount && g.review_count < F.revCount) return false;
  if (F.yearMin && (!g.release_year || g.release_year < F.yearMin)) return false;
  if (F.yearMax && (!g.release_year || g.release_year > F.yearMax)) return false;
  const Lr = LENGTHS[F.length];
  if (Lr && (!g.median_playtime || g.median_playtime < Lr[0] || g.median_playtime >= Lr[1])) return false;
  if (F.sizeMax && g.installed && g.size > F.sizeMax * 1024 ** 3) return false;
  if (F.favOnly && !favSet.has(g.appid)) return false;
  if (F.readyOnly && !(g.installed && g.ready)) return false;
  if (F.freeOnly && !g.is_free) return false;
  for (const h of FILTER_HOOKS) if (!h(g, skip)) return false;
  return true;
}

/* ============================================================ picking */
const sleep = ms => new Promise(r => setTimeout(r, ms));
function markSeen(ids) {
  const t = Math.floor(NOW());
  for (const id of ids) PREFS.seen[id] = t;
  for (const [id, ts] of Object.entries(PREFS.seen)) if (t - ts > 30 * DAY) delete PREFS.seen[id];
}
function recordSkip(g) {
  const s = PREFS.signals[g.appid];
  PREFS.signals[g.appid] = {n: (s ? skipLevel(g.appid) : 0) + 1, t: Math.floor(NOW())};
  learnTags(g, -0.3);
}
async function reelSpin(g, filter) {
  const box = $("#result");
  let iv = 45, t = 0;
  while (t < 2000) {
    const [r] = sample(1, filter);   // the reel flashes likely games more often, too
    box.innerHTML = `<div class="reel">${thumb(r, "rimg")}<div class="rname">${esc(r.name)}</div></div>`;
    emit("spinTick");
    await sleep(iv); t += iv; iv *= 1.13;
  }
}
let SPINNER = reelSpin;   // fx.js swaps in the wheel / instant spinners
async function pick(opts = {}) {
  if (spinning) return;
  if (!guard("beforePick", "pick")) return;
  const filter = opts.filter;
  const cands = filter ? POOL.filter(filter) : POOL;
  if (!cands.length) return toast("Nothing in the hat :( loosen a filter?");
  const [g] = sample(1, filter);
  const p = ODDS.get(g.appid);
  spinning = true;
  emit("spinStart", opts);
  try {
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches && cands.length > 1) await SPINNER(g, filter);
  } finally { spinning = false; }
  markSeen([g.appid]); addHistory(g.appid);
  emit("chosen", g, p, opts);   // state hooks, before the card renders
  show(g, p, true);
  emit("picked", g, p, opts);
  computeOdds(); renderTabCounts();
  if (tab !== "matches") renderList();
}
function pick3() {
  if (spinning) return;
  if (!guard("beforePick", "pick3")) return;
  if (!POOL.length) return toast("Nothing in the hat :( loosen a filter?");
  shortlist = sample(3, null, 0.7).map(g => ({g, p: ODDS.get(g.appid)}));
  markSeen(shortlist.map(x => x.g.appid));
  view = "shortlist"; current = null;
  computeOdds(); renderResult(); savePrefs(); emit("pick3", shortlist);
}
function addHistory(appid) {
  PREFS.history = [{appid, t: Math.floor(NOW())}, ...PREFS.history].slice(0, 100);
  savePrefs(); renderTabCounts();
}
function show(g, p = null, fresh = false) {
  current = g; currentP = p; view = "game";
  renderResult(); if (tab === "matches") renderList();
  if (fresh) sparkles($(".rcard h2"));
}

/* ============================================================ votes */
const VOTE_KIND = {g:"games", t:"tags", ge:"genres", c:"cats", l:"labels"};
function getVote(kind, key) { return PREFS.votes[VOTE_KIND[kind]][key] || 0; }
function setVote(kind, key, lv, quiet) {
  lv = clamp(Math.round(lv), -3, 3);
  const bucket = PREFS.votes[VOTE_KIND[kind]];
  if (lv) bucket[key] = lv; else delete bucket[key];
  if (kind === "g" && lv > 0) delete PREFS.signals[key];
  savePrefs(); computeOdds(); emit("vote", kind, key, lv);
  const name = kind === "g" ? (BYID.get(+key) || {}).name : key;
  if (!quiet) toast(lv ? `${name}: ${LV[lv]} ${lv > 0 ? "(" + mult(2 ** lv) + ")" : "(" + mult(2 ** lv) + ")"} ${lv > 0 ? "♡" : ":c"}` : `${name}: back to neutral`);
  renderResult(); renderList(); renderMixPreview(); renderTabCounts();
}
function meter(kind, key, cls = "") {
  const level = getVote(kind, key);
  let h = `<div class="meter ${cls}" data-vk="${kind}" data-vkey="${esc(key)}">`;
  for (let l = -3; l <= 3; l++) {
    const on = (level < 0 && l < 0 && l >= level) || (level > 0 && l > 0 && l <= level) || (l === 0 && level === 0);
    h += `<button class="seg ${l < 0 ? "sn" : l > 0 ? "sp" : "sz"} ${on ? "on" : ""}" data-lv="${l}" title="${LV[l]} (${mult(2 ** l)})" style="--hh:${7 + Math.abs(l) * 5}px"></button>`;
  }
  return h + (cls.includes("sm") ? "" : `<span class="mlbl">${LV[level]}</span>`) + `</div>`;
}
function tagChip(kind, t) {
  const v = getVote(kind, t);
  return `<span class="tagv ${v > 0 ? "p" : v < 0 ? "n" : ""}" title="${v ? LV[v] : "Click to filter, arrows to vote"}">
    <button class="tag" data-addtag="${esc(t)}" data-addkind="${kind}">${esc(t)}${v > 0 ? " " + "♥".repeat(v) : v < 0 ? " " + "✕".repeat(-v) : ""}</button>
    <button class="tvb" data-tv="${kind}" data-k="${esc(t)}" data-d="1">▲</button><button class="tvb" data-tv="${kind}" data-k="${esc(t)}" data-d="-1">▼</button></span>`;
}
function voteCount() { return Object.values(PREFS.votes).reduce((s, b) => s + Object.keys(b).length, 0); }

/* ============================================================ steam actions */
async function steam(action, g) {
  try {
    const r = await api("/api/open", {appid: g.appid, action});
    if (r.demo && action !== "storeweb") toast("Demo mode, this would open Steam :3");
    else toast({run:`Launching ${g.name}! have fun :3`, install:"Opening the Steam installer…", library:"Opening in Steam…", storeweb:"Opening the store page…"}[action] || "Opening Steam…");
  } catch (e) {
    location.href = action === "storeweb" ? `https://store.steampowered.com/app/${g.appid}/` : `steam://${{run:"rungameid", install:"install", library:"nav/games/details"}[action]}/${g.appid}`;
  }
}

/* ============================================================ rendering: stage */
function renderResult() {
  const box = $("#result");
  if (view === "shortlist") {
    box.innerHTML = `<div class="shortlist">${shortlist.map(({g, p}) => `
      <div class="sl" data-id="${g.appid}" data-p="${p}">${thumb(g)}<div class="t"><b>${esc(g.name)}</b>
      <span class="muted" style="font-size:12.5px;font-weight:700">${fmtHours(g.playtime)}${g.review_pct != null ? " · " + g.review_pct + "% positive" : ""}${g.installed ? " · installed" : ""} · <span style="color:var(--pink-2)">${pct(p)} odds</span></span></div></div>`).join("")}</div>`;
    return;
  }
  if (view !== "game" || !current) {
    const n = POOL.length;
    box.innerHTML = `<div class="empty"><div><svg class="cat"><use href="#cat"/></svg>
      <h2>${n ? "Can't decide what to play? :3" : "The hat is empty :("}</h2>
      <div>${n ? `${n.toLocaleString()} game${n === 1 ? "" : "s"} in the hat, like picking from ~<b>${Math.max(1, Math.round(EFF)).toLocaleString()}</b> with your current odds.<br>Hit <b>Pick a game!</b> or press <span class="kbd" style="border-color:var(--line2)">Space</span>.` : "Loosen a filter or two on the left."}</div></div></div>`;
    return;
  }
  const g = current;
  const fav = favSet.has(g.appid), hid = hidSet.has(g.appid);
  const rev = g.review_pct;
  const revCls = rev == null ? "" : rev >= 80 ? "good" : rev >= 60 ? "mid" : "bad";
  const p = currentP ?? ODDS.get(g.appid);
  const N = POOL.length;
  const {parts} = score(g, true, currentP != null);   // explain the odds as they were at pick time
  parts.sort((a, b) => Math.abs(Math.log(b.x)) - Math.abs(Math.log(a.x)));
  const why = parts.filter(x => Math.abs(Math.log(x.x)) > 0.04).slice(0, 7)
    .map(x => `<span class="wc ${x.x >= 1 ? "up" : "dn"}" title="${esc(FACTORS.find(f => f.k === x.k).name)}">${esc(x.label)}<b>${mult(x.x)}</b></span>`).join("");
  const stats = [
    `<div class="stat"><span class="muted">Played</span><b>${fmtHours(g.playtime)}</b></div>`,
    `<div class="stat"><span class="muted">Last played</span><b>${ago(g.last_played)}</b></div>`,
    rev != null ? `<div class="stat ${revCls}"><span class="muted">Reviews</span><b>${rev}%</b><span class="dim">${g.review_count.toLocaleString()}</span></div>` : "",
    g.median_playtime ? `<div class="stat"><span class="muted">Usually</span><b>${fmtHours(g.median_playtime)}</b></div>` : "",
    g.installed ? `<div class="stat good"><b>Installed</b><span class="dim">${fmtSize(g.size)}</span></div>` : `<div class="stat"><span class="muted">Not installed</span></div>`,
  ].join("");
  const sub = [g.release_year, g.developers?.[0], g.type !== "game" ? g.type : ""].filter(Boolean).map(esc).join(" · ");
  const traits = [...g.genres.map(t => tagChip("ge", t)), ...g.tags.filter(t => !g.genres.includes(t)).slice(0, 10).map(t => tagChip("t", t))].join("");
  box.innerHTML = `<div class="rcard">
    ${thumb(g, "rimg")}
    <div class="rbody">
      ${hookHTML("resultHeadline", g)}<div><h2>${esc(g.name)}</h2><div class="rsub">${sub || (g.meta === "pending" ? "Fetching details…" : "")}</div></div>
      <div class="stats">${stats}</div>
      ${p ? `<div class="oddsbox">
        <div class="oline"><span>${currentP != null ? "Picked with" : "Current odds"}</span><span class="big">${pct(p)}</span>
          <span class="muted">1 in ${Math.max(1, Math.round(1 / p)).toLocaleString()} · ${mult(p * N)} average</span>
          <div class="obar"><i style="width:${Math.min(100, p * N / 4 * 100)}%"></i></div></div>
        ${why ? `<div class="why">${why}</div>` : `<div class="muted" style="font-size:12.5px;font-weight:700">No boosts or nerfs, just luck ✨</div>`}
      </div>` : ""}
      <div class="voterow">How much do you want this one? ${meter("g", g.appid)}</div>
      ${traits ? `<div class="tagrow">${traits}</div>` : ""}
      ${g.short_description ? `<p class="desc">${esc(g.short_description)}</p>` : ""}
      ${hookHTML("resultExtra", g)}
      <div class="actions">
        ${g.installed ? `<button class="btn good" data-act="run"><svg><use href="#i-play"/></svg>Play!</button>`
                      : `<button class="btn good" data-act="install"><svg><use href="#i-down"/></svg>Install</button>`}
        <button class="btn primary" data-act="reroll" title="Also makes it a little less likely for a while (Smart learning)"><svg><use href="#i-paw"/></svg>Nah, another</button>
        <button class="btn ${fav ? "on" : ""}" data-act="fav"><svg><use href="#i-star"/></svg>${fav ? "Favorited" : "Favorite"}</button>
        <button class="btn" data-act="hide"><svg><use href="#i-eye"/></svg>${hid ? "Unhide" : "Never suggest"}</button>
        <button class="btn ghost" data-act="library"><svg><use href="#i-lib"/></svg>Open in Steam</button>
        <button class="btn ghost" data-act="storeweb"><svg><use href="#i-ext"/></svg>Store page</button>
        ${hookHTML("resultActions", g)}
      </div>
    </div></div>`;
}

/* ============================================================ rendering: mixer */
function renderVibes() {
  const opts = Object.entries(VIBES).map(([k, v]) => `<option value="${k}">${v.name}</option>`)
    .concat(Object.keys(PREFS.vibes).sort().map(n => `<option value="u:${esc(n)}">💾 ${esc(n)}</option>`));
  if (PREFS.vibe === "custom") opts.push(`<option value="custom">🎛️ Custom mix</option>`);
  $("#vibe").innerHTML = opts.join("");
  $("#vibe").value = PREFS.vibe;
}
function renderMixer() {
  $("#mixer").innerHTML = FACTORS.map(f => `
    <div class="fx"><span class="ic">${f.ic}</span><span class="nm">${f.name}</span><span class="val" id="mv-${f.k}">${PREFS.mix[f.k] || 0}%</span>
      <input type="range" min="0" max="${f.max}" step="5" value="${PREFS.mix[f.k] || 0}" data-mix="${f.k}">
      <span class="ds">${f.desc}</span></div>`).join("") +
    `<div class="preview" id="mixPreview"></div>`;
  renderMixPreview();
}
function renderMixPreview() {
  const el = $("#mixPreview"); if (!el) return;
  const top = POOL.map(g => [g, ODDS.get(g.appid)]).sort((a, b) => b[1] - a[1]);
  const lo = top.length ? top[top.length - 1][1] : 0;
  el.innerHTML = `<h4>🔮 Live odds</h4>
    <div class="eff">Like picking from ~<b>${Math.max(1, Math.round(EFF)).toLocaleString()}</b> of ${POOL.length.toLocaleString()} games</div>
    ${top.slice(0, 5).map(([g, p]) => `<div class="pv"><span>${esc(g.name)}</span><b style="color:var(--pink-2)">${pct(p)}</b></div>`).join("")}
    ${top.length > 5 ? `<div class="pv dim"><span>Longest shot</span><b>${pct(lo)}</b></div>` : ""}
    <div class="row" style="margin-top:auto;gap:6px"><button class="btn small" id="saveVibe">💾 Save vibe</button>${PREFS.vibe.startsWith("u:") ? `<button class="btn small ghost" id="delVibe">Delete</button>` : ""}</div>`;
}

/* ============================================================ rendering: filters */
function countBy(list, key) {
  const m = new Map();
  for (const g of list) for (const v of g[key]) m.set(v, (m.get(v) || 0) + 1);
  return m;
}
function triChips(el, group, counts, opts = {}) {
  const sel = F[group];
  let items = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  for (const k of Object.keys(sel)) if (!counts.has(k)) items.push([k, 0]);
  const q = (groupSearch[group] || "").toLowerCase();
  if (q) items = items.filter(([k]) => k.toLowerCase().includes(q));
  const chosen = items.filter(([k]) => sel[k]), rest = items.filter(([k]) => !sel[k]);
  const limit = opts.limit && !expanded[group] && !q ? opts.limit : Infinity;
  const shown = [...chosen, ...rest.slice(0, Math.max(0, limit - chosen.length))];
  el.innerHTML = shown.map(([k, c]) => `<button class="chip ${sel[k] > 0 ? "inc" : sel[k] < 0 ? "exc" : ""}" data-tri="${group}" data-v="${esc(k)}">${esc(k)}<span class="c">${c}</span></button>`).join("")
    + (items.length > shown.length ? `<button class="more" data-expand="${group}">Show all ${items.length}</button>`
      : expanded[group] && opts.limit && items.length > opts.limit ? `<button class="more" data-expand="${group}">Show fewer</button>` : "")
    + (!items.length ? `<span class="dim" style="font-size:12.5px;font-weight:700">${opts.empty || "None yet"}</span>` : "");
}
const TYPE_LABEL = {game:"Games", unknown:"Unknown", application:"Software", tool:"Tools", demo:"Demos", dlc:"DLC", music:"Soundtracks", video:"Videos", mod:"Mods", advertising:"Other"};
const PLAY_PRESETS = [["Never played", null, 0], ["Under 2 h", null, 2], ["2 – 10 h", 2, 10], ["10 – 50 h", 10, 50], ["50 h +", 50, null]];
const LAST_OPTS = [["any", "Any time"], ["never", "Never launched"], ["week", "This week"], ["month", "Last 30 days"], ["not30", "Not in 30 days"], ["not180", "Not in 6 months"], ["not365", "Not in a year"]];
const LEN_OPTS = [["any", "Any"], ["short", "Short (< 5 h)"], ["medium", "Medium (5–20 h)"], ["long", "Long (20 h +)"]];

function renderFilters() {
  const base = LIB.filter(baseMatch);
  const tc = new Map();
  for (const g of base) tc.set(g.type, (tc.get(g.type) || 0) + 1);
  const types = [...tc.keys()].sort((a, b) => (a === "game" ? -1 : b === "game" ? 1 : tc.get(b) - tc.get(a)));
  for (const t of F.types) if (!tc.has(t)) types.push(t);
  $("#fType").innerHTML = types.map(t => `<button class="chip ${F.types.includes(t) ? "on" : ""}" data-type="${esc(t)}">${esc(TYPE_LABEL[t] || t)}<span class="c">${tc.get(t) || 0}</span></button>`).join("");
  $("#fPlayPresets").innerHTML = PLAY_PRESETS.map(([l, a, b], i) => `<button class="chip ${F.playMin === a && F.playMax === b ? "on" : ""}" data-play="${i}">${l}</button>`).join("");
  $("#fLast").innerHTML = LAST_OPTS.map(([v, l]) => `<button class="chip ${F.last === v ? "on" : ""}" data-last="${v}">${l}</button>`).join("");
  $("#fLength").innerHTML = LEN_OPTS.map(([v, l]) => `<button class="chip ${F.length === v ? "on" : ""}" data-len="${v}">${l}</button>`).join("");
  const pending = STATUS.enrich && STATUS.enrich.pending ? "Still fetching tags…" : "None";
  triChips($("#fTags"), "tags", countBy(LIB.filter(g => matches(g, "tags")), "tags"), {limit: 30, empty: pending});
  triChips($("#fGenres"), "genres", countBy(LIB.filter(g => matches(g, "genres")), "genres"), {empty: pending});
  triChips($("#fCats"), "cats", countBy(LIB.filter(g => matches(g, "cats")), "categories"), {limit: 14, empty: pending});
  const cols = countBy(LIB.filter(g => matches(g, "cols")), "collections");
  $("#colGroup").style.display = cols.size || Object.keys(F.cols).length ? "" : "none";
  triChips($("#fCols"), "cols", cols);
  const labs = countBy(LIB.filter(g => matches(g, "labels")), "labels");
  $("#labGroup").style.display = labs.size || Object.keys(F.labels || {}).length ? "" : "none";
  F.labels = F.labels || {};
  triChips($("#fLabels"), "labels", labs);
  for (const el of $$(".mode")) for (const b of el.children) b.classList.toggle("on", F.modes[el.dataset.mode] === b.dataset.m);
  $("#presets").innerHTML = Object.keys(PREFS.presets).sort().map(n => `<div class="preset"><span data-load="${esc(n)}" title="Apply">${esc(n)}</span><button data-del="${esc(n)}" title="Delete">✕</button></div>`).join("") || `<span class="dim" style="font-size:12.5px;font-weight:700">Save combos like “Short co-op for Friday night”.</span>`;
}
function syncInputs() {
  $("#q").value = F.q;
  for (const b of $$("#sourceSeg button")) b.classList.toggle("on", b.dataset.v === F.source);
  $("#playMin").value = F.playMin ?? ""; $("#playMax").value = F.playMax ?? "";
  $("#revMin").value = F.revMin; $("#revMinLbl").textContent = F.revMin ? `≥ ${F.revMin}%` : "Any";
  $("#revCount").value = F.revCount ?? "";
  $("#yearMin").value = F.yearMin ?? ""; $("#yearMax").value = F.yearMax ?? "";
  $("#sizeMax").value = F.sizeMax ?? "";
  for (const id of ["favOnly", "readyOnly", "freeOnly", "showHidden"]) $("#" + id).checked = F[id];
  $("#sort").value = PREFS.sort;
}

/* ============================================================ rendering: lists */
const SORTS = {
  odds: (a, b) => (ODDS.get(b.appid) || 0) - (ODDS.get(a.appid) || 0),
  name: (a, b) => a.name.localeCompare(b.name),
  most: (a, b) => b.playtime - a.playtime,
  least: (a, b) => a.playtime - b.playtime || a.name.localeCompare(b.name),
  recent: (a, b) => b.last_played - a.last_played,
  stale: (a, b) => (a.last_played || 0) - (b.last_played || 0) || a.name.localeCompare(b.name),
  rating: (a, b) => (b.review_pct ?? -1) - (a.review_pct ?? -1) || b.review_count - a.review_count,
  newest: (a, b) => (b.release_year || 0) - (a.release_year || 0),
  oldest: (a, b) => (a.release_year || 9999) - (b.release_year || 9999),
  size: (a, b) => b.size - a.size,
};
function card(g, extra = "") {
  const v = getVote("g", g.appid), p = ODDS.get(g.appid);
  const sub = [fmtHours(g.playtime), g.review_pct != null ? g.review_pct + "%" : ""].filter(Boolean).join(" · ");
  return `<div class="card ${current && current.appid === g.appid ? "sel" : ""}" data-id="${g.appid}">
    <div class="qv"><button data-qv="1" title="More likely">▲</button><button data-qv="-1" title="Less likely">▼</button></div>
    <div class="badges">${v ? `<span class="badge ${v > 0 ? "vp" : "vn"}">${v > 0 ? "♥".repeat(v) : "✕".repeat(-v)}</span>` : ""}${favSet.has(g.appid) ? `<span class="badge fav">★</span>` : ""}${g.installed ? `<span class="badge inst">installed</span>` : ""}</div>
    ${thumb(g)}<div class="ci"><div class="cn" title="${esc(g.name)}">${esc(g.name)}</div><div class="cm"><span>${esc(sub)}</span>${p ? `<span class="cp">${pct(p)}</span>` : ""}</div></div>${extra}</div>`;
}
function renderOdds(el) {
  const rows = POOL.map(g => [g, ODDS.get(g.appid)]).sort((a, b) => b[1] - a[1]);
  if (!rows.length) { el.innerHTML = `<div class="list-empty">Nothing in the hat :(</div>`; return; }
  const max = rows[0][1];
  const row = ([g, p], i) => `<div class="orow" data-id="${g.appid}"><span class="rk">${i + 1}</span>${thumb(g)}<span class="nm">${esc(g.name)}</span>
    <div class="obar" style="max-width:none"><i style="width:${(p / max * 100).toFixed(1)}%"></i></div><span class="pc">${pct(p)}</span>${meter("g", g.appid, "sm")}</div>`;
  const top = rows.slice(0, 40), tail = rows.length > 48 ? rows.slice(-8) : [];
  el.innerHTML = `<div class="explain">🔮 These are the real odds for your next pick, from your <b>votes</b>, the <b>vibe mixer</b>, and a sprinkle of <b>chaos</b>.
    Even the longest shot has a <b>${pct(rows[rows.length - 1][1])}</b> chance, so nothing is ever fully locked out (use “Never suggest” for that).
    Right now it's like picking from ~<b>${Math.round(EFF).toLocaleString()}</b> games.</div>
    <div class="orows">${top.map(row).join("")}</div>
    ${tail.length ? `<div class="osec">Long shots 🐢</div><div class="orows">${tail.map((r, j) => row(r, rows.length - tail.length + j)).join("")}</div>` : ""}`;
}
function tasteSuggestions() {
  const sc = new Map();
  for (const g of LIB) {
    if (g.playtime < 120) continue;
    const w = Math.log10(1 + g.playtime / 60);
    g.tags.slice(0, 8).forEach((t, i) => { if (!GENERIC_TAGS.has(t)) sc.set(t, (sc.get(t) || 0) + w / (1 + 0.15 * i)); });
  }
  return [...sc].filter(([t]) => !PREFS.votes.tags[t]).sort((a, b) => b[1] - a[1]).slice(0, 12).map(x => x[0]);
}
function renderTaste(el) {
  const V = PREFS.votes;
  const item = (kind, key, label, k2) => `<div class="titem"><span class="kind">${k2}</span><span class="nm">${esc(label)}</span>${meter(kind, key, "sm")}</div>`;
  const sec = (title, kind, bucket, lab, k2) => {
    const ks = Object.keys(bucket).sort((a, b) => bucket[b] - bucket[a]);
    return ks.length ? `<div class="tsec"><h3>${title}</h3><div class="tlist">${ks.map(k => item(kind, k, lab(k), k2)).join("")}</div></div>` : "";
  };
  const sugg = tasteSuggestions();
  const all = new Set();
  for (const g of LIB) { g.tags.forEach(t => all.add("Tag: " + t)); g.genres.forEach(t => all.add("Genre: " + t)); g.categories.forEach(t => all.add("Feature: " + t)); }
  const body = sec("💖 Games", "g", V.games, k => (BYID.get(+k) || {name: "App " + k}).name, "game")
    + sec("🏷️ Tags", "t", V.tags, k => k, "tag") + sec("🎭 Genres", "ge", V.genres, k => k, "genre") + sec("🧩 Features", "c", V.cats, k => k, "feature");
  el.innerHTML = `<div class="explain">Tell the cat what you like :3 Each level doubles (or halves) the odds: <b>LOVE &lt;3</b> is ×8, <b>Rarely pls</b> is ×⅛.
    Tag, genre and feature votes blend together for every game that has them, so upvoting <b>Roguelike</b> nudges <i>all</i> your roguelikes up, without locking anything else out.</div>
    ${body ? `<div class="listbar">${voteCount()} vote${voteCount() === 1 ? "" : "s"}<span class="spacer"></span><button class="btn small danger" data-clear-what="votes">🧹 Clear all votes</button></div>` : ""}
    <div class="tadd"><input class="num" id="tasteAdd" list="traitList" placeholder="Add a tag, genre or feature to vote on…"><datalist id="traitList">${[...all].sort().map(x => `<option value="${esc(x)}">`).join("")}</datalist>
      <button class="btn small" id="tasteAddBtn">♥ Upvote</button><button class="btn small" id="tasteAddDown">✕ Downvote</button></div>
    ${learnedHTML()}
    ${sugg.length ? `<div class="tsec"><h3>🐾 You seem to like…</h3><div class="chips">${sugg.map(t => `<button class="chip" data-suggest="${esc(t)}">♥ ${esc(t)}</button>`).join("")}</div><div class="hint">Based on the games you've spent the most time in. Click to upvote.</div></div>` : ""}
    ${body || `<div class="list-empty">No votes yet! Use the little meters on a game, or the ▲▼ next to its tags :3</div>`}
`;
}
function learnedHTML() {
  const L = learnedSummary();
  if (!L.likes.length && !L.momentum.length) return "";
  const chips = (arr, cls) => arr.map(t => `<span class="chip ${cls}">${esc(t)}</span>`).join("");
  return `<div class="tsec"><h3>🧠 What the cat has learned</h3>
    ${L.likes.length ? `<div class="hint" style="margin:0 0 6px">Your taste, from hours played, votes, favorites and plays. Powers the “For you” slider.</div><div class="chips">${chips(L.likes, "inc")}${chips(L.dislikes, "exc")}</div>` : ""}
    ${L.combos.length ? `<div class="hint" style="margin:10px 0 6px">Combos you like (together, not just apart):</div><div class="chips">${chips(L.combos, "inc")}</div>` : ""}
    ${L.momentum.length ? `<div class="hint" style="margin:10px 0 6px">Lately (fades over a few weeks):</div><div class="chips">${L.momentum.slice(0, 10).map(([t, v]) => `<span class="chip ${v > 0 ? "inc" : "exc"}">${esc(t)}</span>`).join("")}</div>` : ""}
  </div>`;
}
function renderList() {
  const el = $("#list");
  $("#sort").style.display = $("#sortLbl").style.display = tab === "matches" ? "" : "none";
  if (TABS[tab]) return TABS[tab](el);
  if (tab === "odds") return renderOdds(el);
  if (tab === "taste") return renderTaste(el);
  if (tab === "history") {
    const rows = PREFS.history.map(h => ({h, g: BYID.get(h.appid)})).filter(x => x.g);
    el.innerHTML = rows.length ? `<div class="listbar">${rows.length} pick${rows.length === 1 ? "" : "s"} so far<span class="spacer"></span><button class="btn small danger" data-clear-what="history">🧹 Clear history</button></div><div class="hist">${rows.map(({h, g}) => `<div class="hrow" data-id="${g.appid}">${thumb(g)}<b>${esc(g.name)}</b><span class="muted">${fmtHours(g.playtime)}</span><span class="dim" style="width:120px;text-align:right">${ago(h.t)}</span></div>`).join("")}</div>`
      : `<div class="list-empty">Games you get picked will show up here :3</div>`;
    return;
  }
  if (tab === "hidden") {
    const list = PREFS.hidden.map(id => BYID.get(id)).filter(Boolean);
    el.innerHTML = list.length ? `<div class="grid">${list.map(g => card(g, `<button class="btn small unhide" data-unhide="${g.appid}">Unhide</button>`)).join("")}</div>`
      : `<div class="list-empty">Games you mark “Never suggest” hide here. You can bring them back any time.</div>`;
    return;
  }
  const list = [...POOL].sort(SORTS[PREFS.sort] || SORTS.odds);
  el.innerHTML = list.length
    ? `<div class="grid">${list.slice(0, gridLimit).map(g => card(g)).join("")}</div>` +
      (list.length > gridLimit ? `<div style="text-align:center;margin-top:16px"><button class="btn" id="moreGrid">Show more (${(list.length - gridLimit).toLocaleString()} left)</button></div>` : "")
    : `<div class="list-empty">Nothing matches these filters :(</div>`;
}
function renderTabCounts() {
  $("#tMatch").textContent = POOL.length; $("#tHist").textContent = PREFS.history.length;
  $("#tHid").textContent = PREFS.hidden.length; $("#tTaste").textContent = voteCount() || "";
}
function renderCounts() {
  const n = s => LIB.filter(g => s === "all" || (s === "installed" ? g.installed : !g.installed)).filter(g => F.showHidden || !hidSet.has(g.appid)).length;
  $("#nAll").textContent = n("all"); $("#nInst").textContent = n("installed"); $("#nNot").textContent = n("notinstalled");
  renderTabCounts();
  $("#matchLine").innerHTML = `<b style="color:var(--pink-2)">${POOL.length.toLocaleString()}</b> of ${LIB.filter(baseMatch).length.toLocaleString()} games in the hat`;
}
function renderBanners() {
  const out = [];
  const e = STATUS.enrich || {};
  if (e.pending) {
    const p = e.total ? Math.round(100 * e.done / e.total) : 0;
    out.push(`<div class="banner info"><span>🐾 Sniffing out tags, genres &amp; reviews for your games, ${e.pending.toLocaleString()} to go. Filters fill in as it works; this only happens once.${e.note ? " " + esc(e.note) : ""}</span><span class="spacer"></span><div class="bar"><i style="width:${p}%"></i></div></div>`);
  }
  for (const w of STATUS.warnings || []) out.push(`<div class="banner"><span>${esc(w)}</span><span class="spacer"></span><button class="btn small" data-open-settings>Open settings</button></div>`);
  if (STATUS.demo) out.unshift(`<div class="banner info"><span><b>Demo mode</b>: a made-up library to play around with. Start the app without <code>--demo</code> to use your real Steam games :3</span></div>`);
  $("#banners").innerHTML = out.join("") + hookHTML("banners");
}
function apply({keepGrid} = {}) {
  POOL = LIB.filter(g => matches(g));
  computeOdds();
  if (!keepGrid) gridLimit = 120;
  renderFilters(); renderCounts(); renderList(); renderMixPreview();
  if (view !== "game") renderResult();
  savePrefs();
}

/* ============================================================ data */
async function loadLibrary() {
  const {games} = await api("/api/library");
  LIB = games; BYID = new Map(games.map(g => [g.appid, g]));
  for (const g of LIB) g.labels = (PREFS.labels || {})[g.appid] || [];
  if (current) current = BYID.get(current.appid) || null;
  shortlist = shortlist.map(x => ({g: BYID.get(x.g.appid), p: x.p})).filter(x => x.g);
}
let lastDone = -1;
async function poll() {
  try {
    STATUS = await api("/api/status");
    renderBanners();
    const e = STATUS.enrich;
    if (e.done !== lastDone && (e.done - lastDone >= 25 || !e.pending)) {
      lastDone = e.done;
      await loadLibrary(); apply({keepGrid: true});
      if (view === "game") renderResult();
    }
    setTimeout(poll, e.pending ? 4000 : 30000);
  } catch { setTimeout(poll, 10000); }
}

/* ============================================================ theme */
function renderThemeUI() {
  $("#themeBtn span").textContent = isDark(THEME) ? "🌙" : "☀️";
  $("#themeBtn").title = isDark(THEME) ? "Switch to light mode" : "Switch to dark mode";
  for (const b of $$("#sMode button")) b.classList.toggle("on", b.dataset.v === THEME.mode);
  $("#sFlavor").innerHTML = ["frappe", "macchiato", "mocha"].map(f => {
    const c = CTP[f];
    return `<button class="flavor ${THEME.dark === f ? "on" : ""}" data-flavor="${f}" style="--fl-base:${c.base};--fl-text:${c.text}">${FLAVOR_NAME[f]}
      <span class="dots">${["pink", "mauve", "blue", "green", "peach"].map(k => `<i style="background:${c[k]}"></i>`).join("")}</span></button>`;
  }).join("");
  const pal = CTP[document.documentElement.dataset.flavor];
  $("#sAccent").innerHTML = ACCENTS.map(a => `<button class="sw-btn ${THEME.accent === a ? "on" : ""}" data-accent="${a}" title="${a[0].toUpperCase() + a.slice(1)}" style="background:${pal[a]}"></button>`).join("");
}
function setTheme(patch, msg) {
  applyTheme(Object.assign({}, THEME, patch));
  PREFS.theme = THEME; savePrefs(); renderThemeUI();
  if (msg) toast(msg);
}

/* ============================================================ settings */
function openSettings() {
  const sel = $("#sUser"), users = STATUS.users || [], cur = STATUS.steam_id;
  const known = users.some(u => u.steamid === cur);
  sel.innerHTML = users.map(u => `<option value="${u.steamid}">${esc(u.persona)}${u.most_recent ? " (signed in)" : ""}</option>`).join("") + `<option value="__custom">Another account…</option>`;
  sel.value = !cur || known ? (cur || users[0]?.steamid || "__custom") : "__custom";
  $("#sCustomId").value = known ? "" : (cur || "");
  $("#sCustomId").style.display = sel.value === "__custom" ? "" : "none";
  $("#sKey").value = "";
  $("#sKeyState").innerHTML = STATUS.has_api_key ? `<span class="ok">✓ A key is saved.</span> <a href="#" id="sClearKey">Remove it</a>` : "";
  $("#sPath").value = STATUS.steam_path_override || "";
  $("#sPath").placeholder = STATUS.steam_root ? "Detected: " + STATUS.steam_root : "Not found, e.g. C:\\Program Files (x86)\\Steam";
  $("#sLearn").checked = PREFS.learn;
  $("#sInfo").innerHTML = `<div class="hint">${STATUS.owned_source ? `Owned games loaded from: <b>${esc(STATUS.owned_source)}</b>.` : "Owned games list: not loaded."} ${STATUS.counts.total.toLocaleString()} games, ${STATUS.counts.installed.toLocaleString()} installed.</div>`;
  $("#sErr").textContent = "";
  $("#settings").showModal();
}
async function saveSettings(extra = {}) {
  PREFS.learn = $("#sLearn").checked; savePrefs(); computeOdds();
  if (STATUS.demo) { $("#settings").close(); apply({keepGrid: true}); return toast("Saved :3"); }
  const sel = $("#sUser").value;
  const body = {steam_path: $("#sPath").value.trim(), steam_id: sel === "__custom" ? $("#sCustomId").value.trim() : sel, ...extra};
  const k = $("#sKey").value.trim(); if (k) body.api_key = k;
  const btn = $("#sSave"); btn.disabled = true; btn.textContent = "Loading library…"; $("#sErr").textContent = "";
  try {
    STATUS = await api("/api/config", body);
    await loadLibrary(); renderBanners(); apply();
    $("#settings").close(); toast(`Library loaded: ${STATUS.counts.total.toLocaleString()} games :3`);
    lastDone = -1; poll();
  } catch (e) { $("#sErr").textContent = e.message; }
  finally { btn.disabled = false; btn.textContent = "Save"; }
}

/* ============================================================ events */
function numOrNull(v) { const n = parseFloat(v); return Number.isFinite(n) && n >= 0 ? n : null; }
function setVibe(v) {
  PREFS.vibe = v;
  if (VIBES[v]) PREFS.mix = clone(VIBES[v].m);
  else if (v.startsWith("u:") && PREFS.vibes[v.slice(2)]) PREFS.mix = Object.assign(clone(VIBES.balanced.m), PREFS.vibes[v.slice(2)]);
  renderVibes(); renderMixer(); computeOdds(); renderMixPreview(); renderList(); if (view === "game") renderResult(); else renderResult(); savePrefs();
}
function bind() {
  $("#sourceSeg").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { F.source = b.dataset.v; syncInputs(); apply(); } });
  $("#q").addEventListener("input", e => { F.q = e.target.value.trim(); apply(); });
  $("#pickBtn").onclick = pick;
  $("#pick3Btn").onclick = pick3;
  $("#vibe").onchange = e => { setVibe(e.target.value); toast(`Vibe: ${e.target.selectedOptions[0].textContent}`); };
  $("#mixBtn").onclick = () => { $("#mixer").classList.toggle("open"); $("#mixBtn").classList.toggle("on", $("#mixer").classList.contains("open")); };
  let mixT;
  $("#mixer").addEventListener("input", e => {
    const k = e.target.dataset.mix; if (!k) return;
    PREFS.mix[k] = +e.target.value; $("#mv-" + k).textContent = e.target.value + "%";
    if (PREFS.vibe !== "custom") { PREFS.vibe = "custom"; renderVibes(); }
    clearTimeout(mixT);
    mixT = setTimeout(() => { computeOdds(); renderMixPreview(); renderList(); if (view !== "shortlist") renderResult(); savePrefs(); }, 60);
  });
  $("#mixer").addEventListener("click", async e => {
    if (e.target.id === "saveVibe") {
      const name = await askName("Save this vibe", PREFS.vibe.startsWith("u:") ? PREFS.vibe.slice(2) : "");
      if (!name) return;
      PREFS.vibes[name.slice(0, 40)] = clone(PREFS.mix); PREFS.vibe = "u:" + name.slice(0, 40);
      renderVibes(); renderMixPreview(); savePrefs(); toast("Vibe saved :3");
    }
    if (e.target.id === "delVibe") { delete PREFS.vibes[PREFS.vibe.slice(2)]; setVibe("balanced"); toast("Vibe deleted"); }
  });
  $("#sort").onchange = e => { PREFS.sort = e.target.value; savePrefs(); renderList(); };
  $("#settingsBtn").onclick = openSettings;
  $("#refreshBtn").onclick = async () => {
    const b = $("#refreshBtn"); b.classList.add("spin");
    try { STATUS = await api("/api/refresh", {}); await loadLibrary(); renderBanners(); apply({keepGrid: true}); toast("Library refreshed ✨"); lastDone = -1; }
    catch (e) { toast("Refresh failed: " + e.message); }
    b.classList.remove("spin");
  };
  $("#resetAll").onclick = () => { F = clone(DEFAULT_FILTERS); groupSearch.tags = groupSearch.cats = ""; $$(".mini-search").forEach(i => i.value = ""); syncInputs(); apply(); };

  const numInputs = ["playMin", "playMax", "revCount", "yearMin", "yearMax", "sizeMax"];
  for (const id of numInputs) $("#" + id).addEventListener("input", e => { F[id] = numOrNull(e.target.value); apply(); });
  $("#revMin").addEventListener("input", e => { F.revMin = +e.target.value; $("#revMinLbl").textContent = F.revMin ? `≥ ${F.revMin}%` : "Any"; apply(); });
  for (const id of ["favOnly", "readyOnly", "freeOnly", "showHidden"]) $("#" + id).onchange = e => { F[id] = e.target.checked; apply(); };
  for (const inp of $$(".mini-search")) inp.addEventListener("input", e => { groupSearch[inp.dataset.search] = e.target.value; renderFilters(); });

  $("#filters").addEventListener("click", async e => {
    const t = e.target.closest("button, span[data-load]");
    if (!t) return;
    const d = t.dataset;
    if (d.tri) { const s = F[d.tri]; s[d.v] = s[d.v] > 0 ? -1 : s[d.v] < 0 ? undefined : 1; if (!s[d.v]) delete s[d.v]; apply(); }
    else if (d.type) { F.types = F.types.includes(d.type) ? F.types.filter(x => x !== d.type) : [...F.types, d.type]; apply(); }
    else if (d.play) { const [, a, b] = PLAY_PRESETS[+d.play]; const same = F.playMin === a && F.playMax === b; F.playMin = same ? null : a; F.playMax = same ? null : b; syncInputs(); apply(); }
    else if (d.last) { F.last = d.last; apply(); }
    else if (d.len) { F.length = d.len; apply(); }
    else if (d.m) { F.modes[t.parentElement.dataset.mode] = d.m; apply(); }
    else if (d.clear) { if (d.clear === "play") { F.playMin = F.playMax = null; syncInputs(); } else F[d.clear] = {}; apply(); }
    else if (d.expand) { expanded[d.expand] = !expanded[d.expand]; renderFilters(); }
    else if (d.load) { F = Object.assign(clone(DEFAULT_FILTERS), clone(PREFS.presets[d.load])); syncInputs(); apply(); toast(`Applied “${d.load}”`); }
    else if (d.del) { delete PREFS.presets[d.del]; renderFilters(); savePrefs(); toast(`Deleted “${d.del}”`); }
    else if (t.id === "savePreset") {
      const name = await askName("Save filter preset");
      if (!name) return;
      const p = clone(F); p.q = "";
      PREFS.presets[name.slice(0, 60)] = p; renderFilters(); savePrefs(); toast("Preset saved :3");
    }
  });

  // vote meters + tag arrows anywhere on the page
  document.addEventListener("click", e => {
    const seg = e.target.closest(".meter .seg");
    if (seg) {
      e.stopPropagation();
      const m = seg.parentElement, kind = m.dataset.vk, key = m.dataset.vkey, lv = +seg.dataset.lv;
      setVote(kind, key, getVote(kind, key) === lv ? 0 : lv);
      return;
    }
    const tv = e.target.closest("[data-tv]");
    if (tv) { e.stopPropagation(); setVote(tv.dataset.tv, tv.dataset.k, getVote(tv.dataset.tv, tv.dataset.k) + +tv.dataset.d); return; }
    const qv = e.target.closest("[data-qv]");
    if (qv) { e.stopPropagation(); const id = qv.closest("[data-id]").dataset.id; setVote("g", id, getVote("g", id) + +qv.dataset.qv); }
  }, true);

  $("#result").addEventListener("click", e => {
    const sl = e.target.closest(".sl");
    if (sl) { const g = BYID.get(+sl.dataset.id); addHistory(g.appid); return show(g, +sl.dataset.p, true); }
    const tg = e.target.closest("[data-addtag]");
    if (tg) {
      const grp = {ge: "genres", l: "labels", c: "cats"}[tg.dataset.addkind] || "tags";
      F[grp][tg.dataset.addtag] = 1; apply(); toast(`Only showing “${tg.dataset.addtag}” games now`); return;
    }
    const b = e.target.closest("[data-act]"); if (!b || !current) return;
    const g = current, a = b.dataset.act;
    if (a === "reroll") {
      if (!guard("beforePick", "reroll")) return;
      if (PREFS.learn) recordSkip(g); computeOdds(); emit("reroll", g); pick();
    }
    else if (a === "fav") {
      favSet.has(g.appid) ? favSet.delete(g.appid) : favSet.add(g.appid); PREFS.favorites = [...favSet];
      if (favSet.has(g.appid)) sparkles(b);
      emit("fav", g, favSet.has(g.appid));
      savePrefs(); apply({keepGrid: true}); renderResult();
    }
    else if (a === "hide") {
      if (hidSet.has(g.appid)) { hidSet.delete(g.appid); toast("Welcome back :3"); }
      else { hidSet.add(g.appid); toast(`${g.name} won't be suggested again. bye bye!`); emit("hide", g); }
      PREFS.hidden = [...hidSet]; savePrefs(); apply({keepGrid: true}); renderResult();
    }
    else if (["run", "install", "library", "storeweb"].includes(a)) {
      if (a === "run" || a === "install") { delete PREFS.signals[g.appid]; emit("played", g, a); }
      steam(a, g);
    }
    else emit("action", a, g, b);
  });

  $("#list").addEventListener("click", e => {
    if (e.target.id === "moreGrid") { gridLimit += 240; return renderList(); }
    const sg = e.target.closest("[data-suggest]");
    if (sg) return setVote("t", sg.dataset.suggest, 1);
    if (e.target.id === "tasteAddBtn" || e.target.id === "tasteAddDown") {
      const v = $("#tasteAdd").value.trim(), m = v.match(/^(Tag|Genre|Feature):\s*(.+)$/);
      if (!m) return toast("Pick something from the list :3");
      return setVote({Tag:"t", Genre:"ge", Feature:"c"}[m[1]], m[2], e.target.id === "tasteAddBtn" ? 2 : -2);
    }
    const u = e.target.closest("[data-unhide]");
    if (u) { hidSet.delete(+u.dataset.unhide); PREFS.hidden = [...hidSet]; savePrefs(); apply({keepGrid: true}); return; }
    const c = e.target.closest("[data-id]");
    if (c && BYID.get(+c.dataset.id)) { show(BYID.get(+c.dataset.id)); $("#main").scrollTo({top: 0, behavior: "smooth"}); }
  });
  for (const t of $$(".tab")) t.onclick = () => { tab = t.dataset.tab; $$(".tab").forEach(x => x.classList.toggle("on", x === t)); renderList(); emit("tab", tab); };

  document.addEventListener("click", e => {
    if (e.target.closest("[data-open-settings]")) openSettings();
    if (e.target.closest("[data-close]")) $("#settings").close();
    const ext = e.target.closest("[data-ext]");
    if (ext) { e.preventDefault(); api("/api/open", {appid: 0, action: "apikey"}).catch(() => window.open("https://steamcommunity.com/dev/apikey", "_blank")); }
    if (e.target.id === "sClearKey") { e.preventDefault(); saveSettings({clear_api_key: true}); }
  });
  // "click twice to confirm" clear buttons (History tab, My taste tab, Settings)
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-clear-what]"); if (!b) return;
    if (!b.classList.contains("armed")) {
      b.dataset.label = b.textContent; b.classList.add("armed"); b.textContent = "Sure? Click again";
      setTimeout(() => { if (b.isConnected && b.classList.contains("armed")) { b.classList.remove("armed"); b.textContent = b.dataset.label; } }, 3000);
      return;
    }
    const what = b.dataset.clearWhat;
    if (what === "history") { PREFS.history = []; PREFS.seen = {}; PREFS.shownAt = {}; toast("History cleared 🧹"); }
    if (what === "votes") { PREFS.votes = {games:{}, tags:{}, genres:{}, cats:{}, labels:{}}; toast("All votes cleared 🧹 fresh start :3"); }
    if (what === "learning") { PREFS.signals = {}; PREFS.tagSig = {}; PREFS.sess = {}; PREFS.bandit = {}; toast("Forgot everything it learned from skips & plays 🧹"); }
    if (what === "played") { PREFS.played = []; PREFS.questsDone = {}; toast("Play log cleared 🧹 (calendar, streaks & quest progress too)"); }
    if (what === "queue") { PREFS.queue = []; toast("Play-later queue cleared 🧹"); }
    if (what === "trophies") { PREFS.trophies = {}; PREFS.counters = {}; PREFS.questsDone = {}; toast("Trophies & stats reset 🧹 time to earn them again :3"); }
    if (what === "labels") { PREFS.labels = {}; PREFS.notes = {}; for (const g of LIB) g.labels = []; F.labels = {}; PREFS.votes.labels = {}; apply({keepGrid: true}); toast("Labels & notes cleared 🧹"); }
    if (what === "everything") {
      const keep = {theme: PREFS.theme, fx: PREFS.fx, filters: PREFS.filters, sort: PREFS.sort, learn: PREFS.learn, commit: PREFS.commit && {...PREFS.commit, until: 0}};
      for (const k of ["history", "seen", "shownAt", "signals", "tagSig", "sess", "bandit", "played", "questsDone", "queue", "trophies", "counters",
                       "labels", "notes", "favorites", "hidden", "presets", "vibes", "tonight", "gotdHidden", "resumeHidden"]) delete PREFS[k];
      Object.assign(PREFS, {favorites: [], hidden: [], history: [], presets: {}, vibes: {}, seen: {}, signals: {},
        votes: {games:{}, tags:{}, genres:{}, cats:{}, labels:{}}, vibe: "balanced", mix: clone(VIBES.balanced.m)}, keep);
      favSet = new Set(); hidSet = new Set(); for (const g of LIB) g.labels = [];
      emit("cleared", "everything");   // plug-ins wipe their own data too
      savePrefs(); toast("Everything reset 🧹✨ brand new cat!"); setTimeout(() => location.reload(), 900); return;
    }
    emit("cleared", what);
    b.classList.remove("armed"); b.textContent = b.dataset.label;
    savePrefs(); computeOdds(); renderList(); renderTabCounts(); renderMixPreview();
    if (view !== "shortlist") renderResult();
  });
  $("#themeBtn").onclick = () => {
    const b = $("#themeBtn"); b.classList.add("flip"); setTimeout(() => b.classList.toggle("flip", false), 500);
    const dark = !isDark(THEME);
    setTheme({mode: dark ? "dark" : "light"}, dark ? `Dark mode: ${FLAVOR_NAME[THEME.dark]} 🌙` : "Light mode: Latte ☀️");
  };
  $("#sMode").onclick = e => { const b = e.target.closest("button"); if (b) setTheme({mode: b.dataset.v}); };
  $("#sFlavor").onclick = e => { const b = e.target.closest("[data-flavor]"); if (b) setTheme({dark: b.dataset.flavor, mode: THEME.mode === "light" ? "dark" : THEME.mode}); };
  $("#sAccent").onclick = e => { const b = e.target.closest("[data-accent]"); if (b) setTheme({accent: b.dataset.accent}); };
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (THEME.mode === "system") { applyTheme(THEME); renderThemeUI(); } });
  $("#sUser").onchange = e => { $("#sCustomId").style.display = e.target.value === "__custom" ? "" : "none"; };
  $("#sSave").onclick = () => saveSettings();

  document.addEventListener("keydown", e => {
    if (e.target.matches("input, select, textarea") || document.querySelector("dialog[open]")) return;
    if (e.code === "Space" || e.key === "Enter") { e.preventDefault(); pick(); }
    else if (e.key === "3") pick3();
    else if (e.key === "/") { e.preventDefault(); $("#q").focus(); }
    else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && current && view === "game") {
      e.preventDefault(); setVote("g", current.appid, getVote("g", current.appid) + (e.key === "ArrowUp" ? 1 : -1));
    }
    if (!e.ctrlKey && !e.metaKey && !e.altKey) emit("key", e);   // plug-ins see every plain key
  });
}

async function init() {
  const [status, prefs] = await Promise.all([api("/api/status"), api("/api/prefs")]);
  STATUS = status;
  const defaults = clone(PREFS);
  PREFS = Object.assign(defaults, prefs || {});
  PREFS.votes = Object.assign({games:{}, tags:{}, genres:{}, cats:{}, labels:{}}, PREFS.votes || {});
  PREFS.mix = Object.assign(clone((VIBES[PREFS.vibe] || VIBES.balanced).m), PREFS.mix || {});
  for (const k of ["mode", "avoidRepeats", "offered"]) delete PREFS[k];   // settings from v1
  if (!SORTS[PREFS.sort]) PREFS.sort = "odds";
  F = Object.assign(clone(DEFAULT_FILTERS), PREFS.filters || {});
  F.modes = Object.assign(clone(DEFAULT_FILTERS.modes), F.modes || {});
  favSet = new Set(PREFS.favorites); hidSet = new Set(PREFS.hidden);
  if (PREFS.theme) applyTheme(PREFS.theme);
  await loadLibrary();
  lastDone = STATUS.enrich.done;
  bind(); renderThemeUI(); syncInputs(); renderBanners(); renderVibes(); renderMixer(); apply();
  renderResult();
  emit("init");
  if (!STATUS.demo && !STATUS.steam_root && !STATUS.counts.total) openSettings();
  setTimeout(poll, 3000);
}
