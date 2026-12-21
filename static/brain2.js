"use strict";
/* =====================================================================
   brain2.js: picking engine v6
   · 🙅 reroll reasons: after "Nah, another", tell the cat why (too long for
     now, not that kind of game, already beat it…) and it learns exactly
     that, instead of guessing
   · 👀 revealed preference: the cat picked A, you went and played B, so B
     beats A
   · ⏳ engagement: games you lose hours in vs. games you bounce off
   · 🎯 calibration: the cat fits how sure it should be (a temperature) to
     what you really play after asking it, and keeps score of its guesses
   · 🆕 new in your library, 🏢 studios you like, 🏁 home stretch,
     🔗 what you tend to play next, 💤 just played it
   Everything here is wiped by “Forget what it learned” (and “Reset everything”).
   ===================================================================== */

const r2 = x => Math.round(x * 100) / 100;

/* ================================================================ 🎯 CALIBRATION
   The odds are a softmax over log-weights, p ∝ exp(β·ℓ). Each time you play
   something soon after asking the cat, that's one observation, and β takes a
   small maximum-likelihood step:
       ∂ log p(what you played) / ∂ log β  ∝  ℓ(played) − E_p[ℓ]
   Plays the cat rated above its own average make it bolder (β up); long shots
   make it humbler (β down). If you simply play whatever it picks, β doesn't
   drift at all, which is exactly what a likelihood step should do. β stays
   between ×0.6 and ×1.6 and is pulled gently back toward ×1.              */
function calibState() {   // one object for the session, so a write never lands on a stale copy
  const S = PREFS.calib = PREFS.calib || {};
  if (!("on" in S)) S.on = true; if (!S.beta) S.beta = 1; if (!S.n) S.n = 0; if (!Array.isArray(S.log)) S.log = [];
  return S;
}
ODDS_BETA = () => { const S = PREFS.calib; return S && S.on !== false && PREFS.learn ? S.beta || 1 : 1; };
let GRADE = null;
function rawLogWeights() {   // every game's log-weight, before calibration and balancing
  if (GRADE && GRADE.pool === POOL && GRADE.n === POOL.length && Date.now() - GRADE.t < 800) return GRADE.ls;
  const flat = 1 - 0.6 * (PREFS.mix.chaos || 0) / 100;
  const ls = POOL.map(x => Math.log(Math.max(score(x, false, true).w, 1e-12)) * flat);
  GRADE = {t: Date.now(), pool: POOL, n: POOL.length, ls};
  return ls;
}
function gradeSnapshot(g) {
  const i = POOL.findIndex(x => x.appid === g.appid);
  if (i < 0 || POOL.length < 5) return null;
  // ranked by log-weight with "just shown" ignored: the pick itself was just shown, and that cooldown isn't a verdict
  const ls = rawLogWeights(), li = ls[i];
  let better = 0;
  for (const x of ls) if (x > li + 1e-9) better++;
  return {l: li, ls, q: better / POOL.length, b: ODDS_BETA() * BALANCE.tau};
}
function calibrate(snap) {
  const S = calibState(); if (!S.on || !PREFS.learn || !snap) return;
  let mx = -Infinity; for (const x of snap.ls) if (x > mx) mx = x;
  let z = 0, m1 = 0, m2 = 0;
  for (const x of snap.ls) { const w = Math.exp(snap.b * (x - mx)); z += w; m1 += w * x; m2 += w * x * x; }
  m1 /= z; m2 /= z;
  const sd = Math.sqrt(Math.max(1e-9, m2 - m1 * m1));
  const grad = clamp((snap.l - m1) / sd, -2.5, 2.5);
  const beta = clamp(S.beta * Math.exp(0.03 * grad), 0.6, 1.6);
  S.beta = Math.round((1 + (beta - 1) * 0.99) * 1000) / 1000;
  S.n++;
}
function calibSummary() {
  const S = calibState(), L = S.log.slice(0, 30); if (L.length < 3) return null;
  const q = L.reduce((s, x) => s + x.q, 0) / L.length;
  return {n: L.length, top: clamp(Math.round(q * 100), 1, 100), hits: L.filter(x => x.hit).length, beta: S.beta};
}

/* ================================================================ 👀 WHAT YOU ACTUALLY PLAY
   A play within 3 hours of asking the cat gets graded: where did it sit in the
   odds? That feeds the calibration. And if what you played wasn't the cat's
   latest pick, it's a head-to-head win for what you played (half weight).   */
// the grade has to be taken *before* the play's own learning (tags, mood, auto-tune) lands
let PRE_PLAY = null;
const _logPlayedB2 = logPlayed;
logPlayed = function (g, how) {
  PRE_PLAY = null;
  try {
    const h0 = PREFS.history[0];
    const dup = (PREFS.played || []).some(p => p.appid === g.appid && NOW() - p.t < 2 * 3600);
    if (h0 && NOW() - h0.t < 2 * DAY && !dup) {
      const last = BYID.get(h0.appid);
      PRE_PLAY = {appid: g.appid, snap: gradeSnapshot(g), feats: last && last.appid !== g.appid ? [last.appid, tuneFeatures(g), tuneFeatures(last)] : null};
    }
  } catch (err) { console.error("grade", err); }
  return _logPlayedB2(g, how);
};
on("logged", (g, e) => {
  const pre = PRE_PLAY && PRE_PLAY.appid === g.appid ? PRE_PLAY : null;
  PRE_PLAY = null;
  if (e.backfill) return;
  if ((PREFS.arrivals || {})[g.appid] && NOW() - PREFS.arrivals[g.appid] < 7 * DAY) cnt("newPlayed", 1);
  if (pre) setTimeout(() => decisionPlay(g, e, pre.snap, pre.feats), 0);   // a play spotted in Steam's playtime gets its real time a moment later
});
function decisionPlay(g, e, snap, feats) {
  const H = PREFS.history.filter(h => h.t <= e.t + 300 && e.t - h.t < 3 * 3600);
  if (!H.length) return;   // you didn't ask the cat, so there's no guess to grade
  if (snap) {
    calibrate(snap);
    const S = calibState();
    S.log = [{t: e.t, appid: g.appid, q: Math.round(snap.q * 1000) / 1000, hit: H.some(h => h.appid === g.appid) ? 1 : 0}, ...S.log].slice(0, 60);
  }
  const A = BYID.get(H[0].appid);
  if (A && A.appid !== g.appid && PREFS.learn) {
    const [fw, fl] = feats && feats[0] === A.appid ? feats.slice(1) : [tuneFeatures(g), tuneFeatures(A)];
    eloUpdate(g, A, 0.5);
    tuneStep(fw, fl, TUNE_ETA * 0.5); renderTuneBadges();
    sessNudge(A, -0.3);
    cnt("revealed", 1);
    emit("revealed", g, A);
  }
  savePrefs(); computeOdds(); checkTrophies();
  if (tab === "odds" || tab === "taste") renderList();
}

/* ================================================================ ⏳ ENGAGEMENT
   From the play sessions the app times itself: how long you stay in a game
   compared with your usual session. Long sessions push the game (and a little
   of its kind) up; bouncing off after a few minutes pushes it down. Fades over
   about 4 months.                                                           */
function engageUpdate(g, minutes) {
  if (!g || !PREFS.learn || !(minutes >= 1)) return;
  const ref = SESSLEN ? SESSLEN.med : 45;
  const x = clamp(Math.log2(minutes / ref), -2.5, 2);
  const E = PREFS.engage = PREFS.engage || {};
  const o = E[g.appid] || {s: 0, n: 0, m: 0, t: nowS()}, d = decay(o.t, 120);
  o.s = r2(o.s * d + x); o.m = Math.round(o.m * d + minutes); o.n = r2(o.n * d + 1); o.t = nowS();
  E[g.appid] = o;
  learnTags(g, clamp(0.12 * x, -0.25, 0.25));
  if (minutes < 10) { sessNudge(g, -0.4); cnt("bounces", 1); }
  const ids = Object.keys(E);
  if (ids.length > 800) ids.sort((a, b) => E[a].t - E[b].t).slice(0, ids.length - 600).forEach(i => delete E[i]);
}
function engageOf(g) {
  const o = PREFS.engage && PREFS.engage[g.appid]; if (!o || !o.n) return null;
  return {avg: o.s / o.n, n: o.n * decay(o.t, 120), mins: o.m / o.n};
}
SCORE_HOOKS.push((g, add) => {
  if (!PREFS.learn) return;
  const x = engageOf(g); if (!x || x.n < 0.3) return;
  const m = clamp(2 ** (0.45 * x.avg * x.n / (x.n + 1)), 0.6, 1.7);
  if (Math.abs(Math.log(m)) < 0.04) return;
  add("taste", m, x.avg > 0 ? `⏳ You lose track of time in it (~${fmtMin(x.mins)} a session)` : `💨 You tend to bounce off it (~${fmtMin(x.mins)} a session)`);
});

/* ================================================================ 🆕 NEW IN YOUR LIBRARY
   Games that turn up after the first run get a boost that fades over about a
   month, as long as you haven't really played them yet. A big jump all at once
   (say, after adding an API key) is a fuller library, not new games.      */
function trackArrivals() {
  if (!LIB.length) return;
  const ids = LIB.map(g => g.appid), K = PREFS.known;
  if (!Array.isArray(K) || !K.length) { PREFS.known = ids; savePrefs(); return; }   // first look: nothing is "new"
  const known = new Set(K), fresh = ids.filter(id => !known.has(id));
  const A = PREFS.arrivals = PREFS.arrivals || {};
  for (const [id, t] of Object.entries(A)) if (NOW() - t > 60 * DAY) delete A[id];
  if (!fresh.length) return;
  if (fresh.length <= Math.max(12, 0.08 * K.length)) {
    const t = nowS();
    for (const id of fresh) A[id] = t;
    const g0 = BYID.get(fresh[0]);
    setTimeout(() => toast(fresh.length === 1 ? `🆕 ${g0.name} is new in your library!` : `🆕 ${fresh.length} new games in your library!`), 1500);
  }
  PREFS.known = [...known, ...fresh];
  savePrefs();
}
const arrivalT = g => (PREFS.arrivals || {})[g.appid] || 0;
const isNewArrival = g => { const t = arrivalT(g); return !!t && NOW() - t < 30 * DAY && g.playtime < 120; };
SCORE_HOOKS.push((g, add) => {
  const t = arrivalT(g); if (!t || g.playtime >= 120) return;
  const d = decay(t, 14); if (d < 0.1) return;
  add("backlog", 1 + 2 * d, `🆕 New in your library (${ago(t)})`);
});
const _loadLibraryB2 = loadLibrary;
loadLibrary = async function () {
  await _loadLibraryB2();
  try { trackArrivals(); } catch (e) { console.error("arrivals", e); }
};
on("banners", () => {
  const list = LIB.filter(g => isNewArrival(g) && NOW() - arrivalT(g) < 7 * DAY && !hidSet.has(g.appid)).sort((a, b) => arrivalT(b) - arrivalT(a));
  if (!list.length || (PREFS.arrivalsHidden || 0) >= arrivalT(list[0])) return "";
  return `<div class="banner info"><span class="gi">🆕</span><span><b>New in your library:</b> ${list.slice(0, 3).map(g => esc(g.name)).join(", ")}${list.length > 3 ? ` and ${list.length - 3} more` : ""}</span>
    <span class="spacer"></span><button class="btn small" data-arrivals="pick">🎲 Pick a new one</button><button class="linkbtn" data-arrivals="hide" title="Hide">✕</button></div>`;
});

/* ================================================================ 🏢 STUDIOS
   Studios whose other games you love (or skip) nudge their games the same
   way. Built from the same like-weights as your taste profile, shrunk toward
   neutral for studios you only know one game from.                       */
let STUDIO = null, STUDIO_KEY = null;
function buildStudios() {
  const T = TASTE;
  if (!T) { STUDIO = null; STUDIO_KEY = null; return; }
  if (STUDIO && STUDIO_KEY === TASTE_KEY) return;
  STUDIO_KEY = TASTE_KEY;
  const M = new Map();
  for (const g of LIB) {
    const w = T.W.get(g.appid); if (!w) continue;
    for (const d0 of (g.developers || []).slice(0, 2)) {
      const d = String(d0).trim(); if (!d) continue;
      const o = M.get(d) || {s: 0, n: 0, top: []};
      o.s += w; o.n++;
      o.top.push([w, g]); o.top.sort((a, b) => b[0] - a[0]); if (o.top.length > 3) o.top.length = 3;
      M.set(d, o);
    }
  }
  STUDIO = M;
}
function studioScore(g) {
  if (!STUDIO || !TASTE || !g.developers || !g.developers.length) return null;
  const self = TASTE.W.get(g.appid) || 0;
  let best = null;
  for (const d0 of g.developers.slice(0, 2)) {
    const d = String(d0).trim(), o = STUDIO.get(d); if (!o) continue;
    const n = o.n - (self ? 1 : 0); if (n < 1) continue;
    const v = (o.s - self) / Math.sqrt(n + 1);
    if (!best || Math.abs(v) > Math.abs(best.v)) best = {d, v, fav: o.top.find(([w, x]) => x.appid !== g.appid && w >= 2)};
  }
  return best;
}
SCORE_HOOKS.push((g, add) => {
  const s = studioScore(g); if (!s || Math.abs(s.v) < 0.6) return;
  add("taste", 2 ** (0.22 * clamp(s.v, -2.5, 3)), s.v > 0 ? `🏢 By ${s.d}${s.fav ? `, who made ${s.fav[1].name}` : ""}` : `🏢 ${s.d}'s other games didn't click`);
});

/* ================================================================ 🏁 HOME STRETCH
   Played recently and somewhere between 60% and 110% of a usual run: you're
   close to the end, so it gets a push (unless you said you already beat it). */
SCORE_HOOKS.push((g, add) => {
  if (!g.median_playtime || g.playtime < 60 || (PREFS.beaten && PREFS.beaten[g.appid])) return;
  const r = g.playtime / g.median_playtime, days = g.last_played ? (NOW() - g.last_played) / DAY : 1e4;
  if (r >= 0.6 && r < 1.1 && days < 60) add("backlog", 1.8, `🏁 Home stretch: about ${fmtHours(Math.max(30, g.median_playtime - g.playtime))} to go`);
});

/* ================================================================ 💤 JUST PLAYED IT
   If you've just finished a session of something and ask for a pick, you
   probably want something else. Fades over a few hours.                   */
let JUST = new Map();
function buildJust() {
  JUST = new Map();
  const cut = NOW() - 12 * 3600;
  for (const e of PREFS.played || []) {
    if (e.backfill || e.t < cut || JUST.has(e.appid)) continue;
    JUST.set(e.appid, {t: e.t, end: e.t + (e.minutes || 30) * 60});
  }
}
SCORE_HOOKS.push((g, add) => {
  const L = PREFS.liveSession;
  if (L && L.appid === g.appid) return add("variety", 0.35, "🎮 You're playing it right now");
  const j = JUST.get(g.appid); if (!j) return;
  const hrs = Math.max(0, (NOW() - j.end) / 3600); if (hrs > 12) return;
  add("variety", 1 - 0.5 * Math.exp(-hrs / 4), `💤 You played it ${ago(j.t)}`);
});

/* ================================================================ 🔗 WHAT YOU PLAY NEXT
   From your play log: which kinds of games you tend to move on to after
   others (plays 10 minutes to 8 hours apart). Right after you've played
   something, games of the kinds that usually come next get a nudge.     */
let SEQ = null, SEQ_KEY = "";
// T[x][y]: how many times a game tagged x was followed by one tagged y; out[x]: plays after an x game;
// base[y]: share of "next" games tagged y. Lift = P(y next | what you just played) / P(y next), smoothed.
function buildSeq() {
  const P = (PREFS.played || []).filter(e => !e.backfill && BYID.has(e.appid));
  const key = `${P.length}|${P[0] ? P[0].t : 0}|${LIB.length}`;
  if (key === SEQ_KEY) return SEQ;
  SEQ_KEY = key; SEQ = null;
  const seq = P.slice(0, 400).sort((a, b) => a.t - b.t);
  const T = new Map(), out = new Map(), base = new Map(); let K = 0;
  for (let i = 1; i < seq.length; i++) {
    const a = seq[i - 1], b = seq[i], gap = b.t - a.t;
    if (a.appid === b.appid || gap < 600 || gap > 8 * 3600) continue;
    const X = specificTags(BYID.get(a.appid)).slice(0, 6), Y = specificTags(BYID.get(b.appid)).slice(0, 6);
    if (!X.length || !Y.length) continue;
    K++;
    for (const y of Y) base.set(y, (base.get(y) || 0) + 1);
    for (const x of X) {
      out.set(x, (out.get(x) || 0) + 1);
      let r = T.get(x); if (!r) T.set(x, r = new Map());
      for (const y of Y) r.set(y, (r.get(y) || 0) + 1);
    }
  }
  if (K >= 6) SEQ = {T, out, base, K};
  return SEQ;
}
function seqContext() {
  const L = PREFS.liveSession; if (L && BYID.has(L.appid)) return BYID.get(L.appid);
  const e = (PREFS.played || []).find(x => !x.backfill && BYID.has(x.appid));
  return e && NOW() - (e.t + (e.minutes || 30) * 60) < 6 * 3600 ? BYID.get(e.appid) : null;
}
const seqLift = (S, hit, n, y) => { const p = S.base.get(y) / S.K; return ((hit || 0) + 2 * p) / (n + 2) / p; };
let NEXT = null, NEXT_KEY = "";
function buildNext() {
  const S = buildSeq(), ctx = S ? seqContext() : null;
  const key = `${SEQ_KEY}|${ctx ? ctx.appid : 0}|${Math.floor(NOW() / 900)}`;
  if (key === NEXT_KEY) return;
  NEXT_KEY = key; NEXT = null;
  if (!ctx) return;
  const hit = new Map(); let n = 0;
  for (const x of specificTags(ctx).slice(0, 6)) {
    const r = S.T.get(x); if (!r) continue;
    n += S.out.get(x);
    for (const [y, v] of r) hit.set(y, (hit.get(y) || 0) + v);
  }
  if (n < 3) return;
  const lift = new Map();
  for (const y of S.base.keys()) lift.set(y, seqLift(S, hit.get(y), n, y));
  NEXT = {ctx, lift};
}
function seqInsights() {
  const S = buildSeq(); if (!S) return [];
  const res = [];
  for (const [x, r] of S.T) {
    const n = S.out.get(x); if (n < 3) continue;
    let best = null;
    for (const [y, v] of r) {
      if (y === x || v < 2) continue;
      const l = seqLift(S, v, n, y);
      if (l >= 1.4 && (!best || l > best[2])) best = [x, y, l];
    }
    if (best) res.push(best);
  }
  return res.sort((a, b) => b[2] - a[2]).slice(0, 3);
}
SCORE_HOOKS.push((g, add) => {
  const N = NEXT; if (!N || g.appid === N.ctx.appid) return;
  let s = 0, n = 0, best = null, bl = 0;
  for (const t of specificTags(g).slice(0, 6)) {
    const l = N.lift.get(t); if (!l) continue;
    const ll = Math.log(l); s += ll; n++;
    if (ll > bl) { bl = ll; best = t; }
  }
  if (!n) return;
  const m = clamp(Math.exp(s / Math.sqrt(n)), 0.65, 1.6);
  if (Math.abs(Math.log(m)) < 0.04) return;
  add("mood", m, m > 1 && best ? `🔗 After ${N.ctx.name}, you often go for ${best}` : `🔗 Not what you usually play after ${N.ctx.name}`);
});

/* ================================================================ 🙅 REROLL REASONS
   A plain reroll has to guess: was it the game, its kind, or just the moment?
   It blames a bit of each. Say why, and the cat swaps that guess for the real
   reason: it takes back what didn't apply and learns what did.            */
const RR = {
  game:    {ic: "🙅", name: "Not that game"},
  kind:    {ic: "🚫", name: "Not that kind of game now"},
  long:    {ic: "⏳", name: "Too long for now"},
  short:   {ic: "🍖", name: "Want something bigger"},
  install: {ic: "💾", name: "Don't want to download"},
  beaten:  {ic: "🏁", name: "Already beat it"},
};
let RR_PENDING = null, LAST_RR = null;
function rrOptions(g) {
  const fit = sessionFit(g), o = ["game"];
  if (specificTags(g).length) o.push("kind");
  if (fit < 0.25) o.push("long");
  if (fit > -0.25) o.push("short");
  if (!g.installed) o.push("install");
  if (g.playtime >= 60 && !(PREFS.beaten || {})[g.appid]) o.push("beaten");
  return o;
}
on("reroll", g => { RR_PENDING = {prev: g.appid, snap: BACK[BACK.length - 1] || null, t: nowS()}; });
on("chosen", g => {
  LAST_RR = RR_PENDING && nowS() - RR_PENDING.t < 30 && RR_PENDING.prev !== g.appid ? {...RR_PENDING, next: g.appid} : null;
  RR_PENDING = null;
});
on("resultHeadline", g => {
  const R = LAST_RR; if (!R || R.next !== g.appid) return "";
  const p = BYID.get(R.prev); if (!p) return "";
  if (R.done) return `<div class="rrwhy done">✓ ${esc(R.msg)}</div>`;
  return `<div class="rrwhy" role="group" aria-label="Why not ${esc(p.name)}?"><span class="rrq">Why not <b>${esc(p.name)}</b>?</span>
    ${rrOptions(p).map(k => `<button class="rrb" data-act="rrwhy" data-rr="${k}">${RR[k].ic} ${RR[k].name}</button>`).join("")}
    <button class="rrb x" data-act="rrwhy" data-rr="x" title="Don't say" aria-label="Don't say">✕</button></div>`;
});
function applyReason(kind) {
  const R = LAST_RR; if (!R || R.done) return;
  if (kind === "x") { LAST_RR = null; return renderResult(); }
  const g = BYID.get(R.prev); if (!g || !RR[kind]) return;
  const s = R.snap && R.snap.appid === g.appid ? R.snap : null;
  // what a plain reroll did: blamed the game (skip), its kind (tags, mood, acceptance) and its traits (auto-tune)
  const notKind = () => { learnTags(g, 0.3); sessNudge(g, 0.7); banditUpdate(g, "b", -1); };
  const notGame = () => { if (s) { if (s.sig) PREFS.signals[g.appid] = {...s.sig}; else delete PREFS.signals[g.appid]; } };
  const notTraits = () => { const T = tuneState(); if (s && T.n === s.n + 1) Object.assign(T, {g: clone(s.tune), n: s.n}); };
  const tags = specificTags(g).slice(0, 2).join(" & ") || "that kind of game";
  let msg = "";
  if (kind === "game") {
    notKind();
    const o = PREFS.signals[g.appid]; if (o && PREFS.learn) o.n = r2(o.n + 1);
    msg = `Got it: less ${g.name} for a while. Its kind of game is still fine 👍`;
  } else if (kind === "kind") {
    notGame(); sessNudge(g, -1); learnTags(g, -0.15);
    msg = `Got it: less ${tags} for the next few hours`;
  } else if (kind === "long" || kind === "short") {
    notKind(); notGame(); notTraits();
    PREFS.lenPref = {dir: kind === "long" ? 1 : -1, t: nowS()};
    msg = kind === "long" ? "Got it: quicker games for the next few hours ⚡" : "Got it: bigger games for the next few hours 🍖";
  } else if (kind === "install") {
    notKind(); notGame(); notTraits();
    PREFS.readyPref = {t: nowS()};
    msg = "Got it: installed games first for the next few hours 📦";
  } else if (kind === "beaten") {
    notKind(); notGame(); notTraits();
    (PREFS.beaten = PREFS.beaten || {})[g.appid] = nowS();
    msg = `Nice, you beat ${g.name}! 🏁 It won't count as backlog any more`;
  }
  R.done = kind; R.msg = msg;
  cnt("reasons", 1); savePrefs(); computeOdds();
  renderResult(); renderTuneBadges(); renderMixPreview(); renderTonight();
  if (tab === "odds") renderList();
  toast(msg); sfx("pop"); checkTrophies();
  emit("rerollReason", g, kind);
}
on("action", (a, g, b) => { if (a === "rrwhy") applyReason(b.dataset.rr); });
const _goBackB2 = goBack;
goBack = function () { LAST_RR = null; return _goBackB2(); };

// what the reasons leave behind: a few hours of "quicker" / "bigger" / "installed first", and "beaten"
const ctxActive = o => o && decay(o.t, 3 / 24) >= 0.1;
SCORE_HOOKS.push((g, add) => {
  const t = TN(), L = PREFS.lenPref, R = PREFS.readyPref;
  if (ctxActive(L) && t.time === "any") {
    const d = decay(L.t, 3 / 24), fit = sessionFit(g) * L.dir;
    if (Math.abs(fit) > 0.1) add("tonight", 2 ** (1.3 * fit * d), L.dir > 0 ? (fit > 0 ? "⚡ Quick, like you asked" : "⚡ Long, and you wanted quick") : (fit > 0 ? "🍖 Big, like you asked" : "🍖 Short, and you wanted big"));
  }
  if (ctxActive(R)) { const d = decay(R.t, 3 / 24); add("tonight", (g.installed ? 1.8 : 0.35) ** d, g.installed ? "📦 Installed, like you asked" : "📦 Needs a download"); }
  else if (t.time === "short" && !g.installed) add("tonight", 0.6, "📦 Needs a download first");
  if (PREFS.beaten && PREFS.beaten[g.appid]) add("backlog", 0.25, "🏁 You beat it");
});
// "Probably finished" also means "you told the cat you beat it"
{
  const fin = SMART.find(x => x[0] === "finished");
  if (fin) { const f0 = fin[2]; fin[2] = g => f0(g) || !!(PREFS.beaten || {})[g.appid]; SMART_FN.finished = fin[2]; }
}
const _renderTonightB2 = renderTonight;
renderTonight = function () {
  _renderTonightB2();
  const pills = [];
  const L = PREFS.lenPref, R = PREFS.readyPref;
  if (ctxActive(L)) pills.push(`<span class="ctxpill" title="From a reroll reason. Fades over a few hours.">${L.dir > 0 ? "⚡ Quicker games for now" : "🍖 Bigger games for now"}<button class="linkbtn" data-ctxclear="len" aria-label="Stop">✕</button></span>`);
  if (ctxActive(R)) pills.push(`<span class="ctxpill" title="From a reroll reason. Fades over a few hours.">📦 Installed first<button class="linkbtn" data-ctxclear="ready" aria-label="Stop">✕</button></span>`);
  if (pills.length) $("#tonight .spacer")?.insertAdjacentHTML("beforebegin", pills.join(""));
};

/* ================================================================ 🧠 showing what it learned */
function brain2HTML() {
  const bits = [], chips = (arr, f) => `<div class="chips b2chips">${arr.map(f).join("")}</div>`;
  const cs = calibSummary();
  if (cs) bits.push(`<div class="b2row"><span class="b2ic">🎯</span><span>When you play something soon after asking, it was in the cat's <b>top ${cs.top}%</b> on average
    (your last ${cs.n}; pure luck would be about 50%)${cs.hits ? `, and <b>${cs.hits}</b> of them were its actual pick` : ""}.${Math.abs(cs.beta - 1) >= 0.03 ? ` So it's ${cs.beta > 1 ? "a bit bolder" : "a bit more careful"} now (confidence ${mult(cs.beta)}).` : ""}</span></div>`);
  if (STUDIO) {
    const st = [...STUDIO].map(([d, o]) => [d, o.s / Math.sqrt(o.n + 1), o.n]).filter(x => x[1] >= 1 && x[2] >= 2).sort((a, b) => b[1] - a[1]).slice(0, 6);
    if (st.length) bits.push(`<div class="b2row"><span class="b2ic">🏢</span><span>Studios you seem to like:</span></div>${chips(st, ([d]) => `<span class="chip inc">${esc(d)}</span>`)}`);
  }
  const E = Object.keys(PREFS.engage || {}).map(id => [BYID.get(+id), BYID.has(+id) && engageOf(BYID.get(+id))]).filter(x => x[0] && x[1] && x[1].n >= 0.3);
  const lost = E.filter(x => x[1].avg > 0.4).sort((a, b) => b[1].avg - a[1].avg).slice(0, 6);
  const bounce = E.filter(x => x[1].avg < -0.6).sort((a, b) => a[1].avg - b[1].avg).slice(0, 6);
  if (lost.length) bits.push(`<div class="b2row"><span class="b2ic">⏳</span><span>You lose track of time in:</span></div>${chips(lost, ([g, x]) => `<span class="chip inc">${esc(g.name)} <span class="c">~${fmtMin(x.mins)}</span></span>`)}`);
  if (bounce.length) bits.push(`<div class="b2row"><span class="b2ic">💨</span><span>You tend to bounce off:</span></div>${chips(bounce, ([g, x]) => `<span class="chip">${esc(g.name)} <span class="c">~${fmtMin(x.mins)}</span></span>`)}`);
  const seq = seqInsights();
  if (seq.length) bits.push(`<div class="b2row"><span class="b2ic">🔗</span><span>${seq.map(([x, y]) => `After <b>${esc(x)}</b> you often go for <b>${esc(y)}</b>`).join(" · ")}</span></div>`);
  const L = PREFS.lenPref, R = PREFS.readyPref, nb = Object.keys(PREFS.beaten || {}).filter(id => BYID.has(+id)).length;
  const now = [ctxActive(L) && (L.dir > 0 ? "quicker games" : "bigger games"), ctxActive(R) && "installed games first"].filter(Boolean);
  if (now.length || nb) bits.push(`<div class="b2row"><span class="b2ic">🙅</span><span>${now.length ? `From your reroll reasons: <b>${now.join(" and ")}</b> for the next few hours. ` : ""}${nb ? `${nb} game${nb === 1 ? "" : "s"} marked as beaten.` : ""}</span></div>`);
  const fresh = LIB.filter(isNewArrival).sort((a, b) => arrivalT(b) - arrivalT(a)).slice(0, 6);
  if (fresh.length) bits.push(`<div class="b2row"><span class="b2ic">🆕</span><span>New in your library, getting a boost for a few weeks:</span></div>${chips(fresh, g => `<span class="chip">${esc(g.name)}</span>`)}`);
  return bits.length ? `<div class="tsec b2"><h3>🔬 More the cat has figured out</h3>${bits.join("")}
    <div class="hint">“Forget what it learned” in Settings wipes all of this.</div></div>` : "";
}
const _learnedHTMLB2 = learnedHTML;
learnedHTML = function () { return _learnedHTMLB2() + brain2HTML(); };

const _renderOddsB2 = renderOdds;
renderOdds = function (el) {
  _renderOddsB2(el);
  const ex = el.querySelector(".explain"), cs = calibSummary(), S = calibState();
  if (!ex || (!cs && Math.abs(S.beta - 1) < 0.03)) return;
  ex.insertAdjacentHTML("beforeend", `<br>🎯 <b>Calibration</b>: ${cs ? `what you play after asking lands in the cat's top ${cs.top}% on average. ` : ""}${S.on && PREFS.learn && Math.abs(S.beta - 1) >= 0.03
    ? `It's playing it ${S.beta > 1 ? "a little bolder" : "a little safer"} (confidence ${mult(S.beta)}).` : "Its confidence is right where it started."}`);
};

const _renderMixerB2 = renderMixer;
renderMixer = function () {
  _renderMixerB2();
  const S = calibState();
  $(".tunebox")?.insertAdjacentHTML("beforeend", `<div class="tb"><label class="toggle"><input type="checkbox" id="calibOn" ${S.on ? "checked" : ""}><span class="sw"></span>🎯 Calibrate</label>
    <span class="hint">Learns how sure to be from what you actually play after asking<span id="calibN"></span>.</span><button class="linkbtn" id="calibReset">reset</button></div>`);
  renderCalibBadge();
};
function renderCalibBadge() {
  const S = calibState(), n = $("#calibN"), r = $("#calibReset");
  if (n) n.textContent = S.n ? ` (${S.n} so far${Math.abs(S.beta - 1) >= 0.03 ? `, confidence ${mult(S.beta)}` : ""})` : "";
  if (r) r.hidden = !S.n && !S.log.length;
}

/* ================================================================ trophies */
TROPHIES.push(
  {id: "reasons5", ic: "🗣️", name: "Use your words",  desc: "Tell the cat why you rerolled, 5 times",              test: c => (c.reasons || 0) >= 5},
  {id: "revealed", ic: "👀", name: "Change of heart", desc: "Play something other than the cat's pick",             test: c => (c.revealed || 0) >= 1},
  {id: "mind",     ic: "🎯", name: "Mind reader",     desc: "10 plays after asking, in the cat's top 15% on average", test: () => { const s = calibSummary(); return !!s && s.n >= 10 && s.top <= 15; }},
  {id: "newtoy",   ic: "🆕", name: "New toy",         desc: "Play a game within a week of it joining your library", test: c => (c.newPlayed || 0) >= 1},
  {id: "beaten3",  ic: "🏁", name: "Credits rolled",  desc: "Mark 3 games as beaten",                              test: () => Object.keys(PREFS.beaten || {}).length >= 3},
);

/* ================================================================ wiring */
on("beforeOdds", () => {
  buildStudios(); buildJust(); buildNext();
  for (const k of ["lenPref", "readyPref"]) if (PREFS[k] && !ctxActive(PREFS[k])) delete PREFS[k];
});
on("sessionEnd", (g, minutes) => { if (g) { engageUpdate(g, minutes); savePrefs(); computeOdds(); } });
on("cleared", what => {
  if (what === "learning" || what === "everything") {
    for (const k of ["engage", "lenPref", "readyPref", "beaten"]) delete PREFS[k];
    PREFS.calib = {on: what === "everything" ? true : calibState().on, beta: 1, n: 0, log: []};
    LAST_RR = null; STUDIO = null; STUDIO_KEY = null;
  }
  if (what === "played") calibState().log = [];   // the scoreboard is about plays
  if (what === "history") { LAST_RR = null; RR_PENDING = null; }
  if (what === "everything") { for (const k of ["known", "arrivals", "arrivalsHidden"]) delete PREFS[k]; }
  SEQ_KEY = ""; NEXT_KEY = "";
  renderCalibBadge(); renderTonight();
});
on("init", () => {
  calibState();
  $("#mixer").addEventListener("change", e => {
    if (e.target.id !== "calibOn") return;
    calibState().on = e.target.checked;
    toast(e.target.checked ? "🎯 Calibration on" : "🎯 Calibration off: confidence stays at ×1");
    savePrefs(); computeOdds(); renderCalibBadge(); renderMixPreview(); renderList(); if (view === "game") renderResult();
  });
  $("#mixer").addEventListener("click", e => {
    if (e.target.id !== "calibReset") return;
    Object.assign(calibState(), {beta: 1, n: 0, log: []});
    savePrefs(); computeOdds(); renderCalibBadge(); renderMixPreview(); renderList(); if (view === "game") renderResult();
    toast("🎯 Calibration reset: confidence back to ×1");
  });
  document.addEventListener("click", e => {
    const a = e.target.closest("[data-arrivals]");
    if (a) {
      if (a.dataset.arrivals === "hide") { PREFS.arrivalsHidden = nowS(); savePrefs(); return renderBanners(); }
      if (!POOL.some(isNewArrival)) return toast("None of the new games match your filters right now :(");
      $("#main").scrollTo({top: 0, behavior: "smooth"});
      return pick({filter: isNewArrival});
    }
    const c = e.target.closest("[data-ctxclear]");
    if (c) {
      delete PREFS[c.dataset.ctxclear === "len" ? "lenPref" : "readyPref"];
      savePrefs(); computeOdds(); renderTonight(); renderMixPreview(); renderList();
      toast("Okay, back to normal :3");
    }
  });
  renderTonight(); renderBanners();
});
