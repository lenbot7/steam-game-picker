"use strict";
/* =====================================================================
   brain.js: picking engine v5
   · 🤖 auto-tune: learns how much each mixer slider matters to you, from
     the choices you make (3-choice picks, duels, This or That, what you
     play vs reroll). Gains stay between ×0.5 and ×1.7, and your explicit
     votes, the Tonight bar, variety and chaos are never tuned.
   · 🥊 matchup ratings: every head-to-head choice updates an Elo rating
   · 🥊 This or That: quick-fire rounds that teach the cat fast
   · 🎮 play sessions: notices when Steam is running a game, times it and
     asks how it was. Plays it didn't see are caught from Steam's playtime.
   · 😍 enjoyment ratings, ⏱️ session-length learning, a time-of-week
     prior, 🃏 wildcard picks, ↩ go back, smart filters, a better Odds tab
     with a 1,000-pick simulation, and a History timeline
   ===================================================================== */

const fmtMin = m => m < 60 ? `${Math.max(1, Math.round(m))} min` : `${(m / 60).toFixed(m < 600 ? 1 : 0).replace(/\.0$/, "")} h`;
const catNameOr = () => (PREFS.cat && PREFS.cat.name) || "The cat";

/* ================================================================ 🤖 AUTO-TUNE
   A game's log-weight is a sum over factors:  ln w = Σ gainₖ · dₖ(game),
   where dₖ is what factor k contributes at its slider strength. When you
   prefer game A over B we treat it as a logistic-regression example,
   P(A over B) = σ(ln w_A − ln w_B), and take one gradient step on
   θₖ = ln gainₖ:   θₖ += η · (1 − P) · gainₖ · (dₖ(A) − dₖ(B)),
   with a little weight decay pulling every gain back toward ×1.        */
const TUNE_SKIP = new Set(["votes", "tonight", "variety", "chaos"]);
const TUNE_LO = Math.log(0.5), TUNE_HI = Math.log(1.7), TUNE_ETA = 0.05, TUNE_L2 = 0.002;
function tuneState() {
  const T = PREFS.autotune = PREFS.autotune || {};
  if (!("on" in T)) T.on = true; if (!T.g) T.g = {}; if (!T.n) T.n = 0;
  return T;
}
FACTOR_GAIN = k => { const T = PREFS.autotune; return T && T.on !== false && T.g && T.g[k] ? Math.exp(T.g[k]) : 1; };

function tuneFeatures(g) {
  const d = {};
  for (const x of score(g, true, true).parts) {
    if (x.k === "variety" || !x.s) continue;
    d[x.k] = (d[x.k] || 0) + Math.log(x.f) * x.s / FACTOR_GAIN(x.k);
  }
  return d;
}
let TUNE_AVG = null;
function tuneAvg() {   // the "typical game in the hat", from a random sample
  if (TUNE_AVG) return TUNE_AVG;
  const avg = {}, n = Math.min(60, POOL.length);
  for (let i = 0; i < n; i++) {
    const g = POOL[Math.floor(Math.random() * POOL.length)];
    for (const [k, v] of Object.entries(tuneFeatures(g))) avg[k] = (avg[k] || 0) + v / n;
  }
  return (TUNE_AVG = avg);
}
function tuneStep(a, b, eta = TUNE_ETA) {
  const T = tuneState(); if (!T.on || !PREFS.learn) return;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  let z = 0;
  for (const k of keys) z += FACTOR_GAIN(k) * ((a[k] || 0) - (b[k] || 0));
  const surprise = 1 - 1 / (1 + Math.exp(-clamp(z, -30, 30)));
  for (const k of keys) {
    if (TUNE_SKIP.has(k)) continue;
    const gk = T.g[k] || 0;
    T.g[k] = clamp(gk + eta * surprise * Math.exp(gk) * ((a[k] || 0) - (b[k] || 0)), TUNE_LO, TUNE_HI);
  }
  for (const k of Object.keys(T.g)) { T.g[k] = Math.round(T.g[k] * (1 - TUNE_L2) * 1e4) / 1e4; if (Math.abs(T.g[k]) < 0.005) delete T.g[k]; }
  T.n++;
}
function renderTuneBadges() {
  const T = tuneState();
  for (const f of FACTORS) {
    const v = $(`#mv-${f.k}`); if (!v) continue;
    const nm = v.parentElement.querySelector(".nm");
    nm.querySelector(".tunebadge")?.remove();
    const gk = T.on ? T.g[f.k] || 0 : 0;
    if (Math.abs(gk) < 0.03) continue;
    const m = PREFS.mix[f.k] || 0;
    nm.insertAdjacentHTML("beforeend", `<span class="tunebadge ${gk > 0 ? "up" : "dn"}" title="Auto-tune learned this matters ${gk > 0 ? "more" : "less"} to you, so ${m}% works like ${Math.round(m * Math.exp(gk))}%">🤖 ${mult(Math.exp(gk))}</span>`);
  }
  const n = $("#tuneN"); if (n) n.textContent = T.n ? ` (${T.n} so far)` : "";
  const r = $("#tuneReset"); if (r) r.hidden = !Object.keys(T.g).length;
}
const _renderMixer = renderMixer;
renderMixer = function () {
  _renderMixer();
  const T = tuneState();
  $("#mixPreview").insertAdjacentHTML("beforebegin", `<div class="tunebox">
    <div class="tb"><label class="toggle"><input type="checkbox" id="tuneOn" ${T.on ? "checked" : ""}><span class="sw"></span>🤖 Auto-tune</label>
      <span class="hint">Learns how much each slider matters to you from the choices you make<span id="tuneN"></span>. Never touches your votes.</span>
      <button class="linkbtn" id="tuneReset">reset</button></div>
    <div class="tb"><label class="toggle"><input type="checkbox" id="balOn" ${PREFS.autobalance !== false ? "checked" : ""}><span class="sw"></span>⚖️ Auto-balance</label>
      <span class="hint">Stops a handful of heavily boosted games from hogging the hat.</span></div></div>`);
  renderTuneBadges();
};

/* ================================================================ 🥊 MATCHUP RATINGS (Elo)
   Every "this one, not that one" moves both games' ratings. New games move
   fast (K≈40), well-tested ones slowly (K→8). The factor trusts a rating
   more as matchups pile up, n/(n+3), and old results fade (6-month half-life). */
function eloRec(id) { const E = PREFS.elo = PREFS.elo || {}; return E[id] || (E[id] = {r: 1500, w: 0, l: 0, t: nowS()}); }
function eloEff(e) { const n = e.w + e.l; return 1500 + (e.r - 1500) * (n / (n + 3)) * decay(e.t || NOW(), 180); }
function eloUpdate(win, lose, k = 1) {
  if (!win || !lose || win.appid === lose.appid) return;
  const a = eloRec(win.appid), b = eloRec(lose.appid);
  const K = e => (32 / (1 + (e.w + e.l) / 8) + 8) * k;
  const ea = 1 / (1 + 10 ** ((b.r - a.r) / 400)), ka = K(a), kb = K(b);
  a.r = Math.round((a.r + ka * (1 - ea)) * 10) / 10;
  b.r = Math.round((b.r - kb * (1 - ea)) * 10) / 10;
  a.w++; b.l++; a.t = b.t = nowS();
  TASTE_KEY = "";   // matchups feed the taste profile too
  const E = PREFS.elo, ids = Object.keys(E);
  if (ids.length > 1500) ids.sort((x, y) => E[x].t - E[y].t).slice(0, ids.length - 1200).forEach(i => delete E[i]);
}
SCORE_HOOKS.push((g, add) => {
  const e = PREFS.elo && PREFS.elo[g.appid]; if (!e || !(e.w + e.l)) return;
  const m = clamp(2 ** ((eloEff(e) - 1500) / 180), 0.5, 2.5), n = e.w + e.l;
  if (Math.abs(Math.log(m)) < 0.03) return;
  add("votes", m, m > 1 ? `🥊 Won ${e.w} of ${n} matchup${n === 1 ? "" : "s"}` : `🥊 Lost ${e.l} of ${n} matchup${n === 1 ? "" : "s"}`);
});

/* ================================================================ 😍 ENJOYMENT
   After a play session the cat asks how it was. Ratings make a game more
   (or less) likely, feed your taste profile, and fade over ~6 months.   */
const RATE_OPTS = [[2, "😍", "Loved it"], [1, "🙂", "Good"], [0, "😐", "Meh"], [-1.5, "😴", "Boring"]];
SCORE_HOOKS.push((g, add) => {
  const j = PREFS.enjoy && PREFS.enjoy[g.appid]; if (!j) return;
  const n = j.n * decay(j.t, 180), m = 2 ** (0.5 * j.v * n / (n + 0.5));
  if (Math.abs(Math.log(m)) < 0.03) return;
  add("votes", m, j.v >= 1.5 ? "😍 You loved your last session" : j.v > 0.4 ? "🙂 You enjoyed it last time" : j.v <= -0.8 ? "😴 It bored you last time" : "😐 It was just okay last time");
});
const _likeWeight = likeWeight;
likeWeight = function (g, plays) {
  let w = _likeWeight(g, plays);
  const e = PREFS.elo && PREFS.elo[g.appid];
  if (e && e.w + e.l) w += clamp((eloEff(e) - 1500) / 120, -2, 2);
  const j = PREFS.enjoy && PREFS.enjoy[g.appid];
  if (j) w += 1.3 * j.v * Math.min(1, j.n * decay(j.t, 180));
  return w;
};

/* ================================================================ ⏱️ SESSION LENGTH + time-of-week prior
   From play sessions with a known length, the cat learns how long you
   usually play, weighted toward sessions at this time of day. Short
   sessions favor pick-up-and-play games, long ones favor big games.
   With no data yet, a mild prior: late nights lean short, weekends big. */
let SESSLEN = null;
function buildSessLen() {
  SESSLEN = null;
  const xs = (PREFS.played || []).filter(e => e.minutes >= 3 && !e.backfill && BYID.has(e.appid));
  if (xs.length < 5) return;
  const d = new Date(), hr = d.getHours() + d.getMinutes() / 60, wk = d.getDay() % 6 === 0;
  const pts = xs.map(e => {
    const pd = new Date(e.t * 1000); let dh = Math.abs(pd.getHours() + pd.getMinutes() / 60 - hr); dh = Math.min(dh, 24 - dh);
    return [e.minutes, Math.exp(-(dh * dh) / 12.5) * ((pd.getDay() % 6 === 0) === wk ? 1 : 0.5)];
  });
  const local = pts.reduce((s, p) => s + p[1], 0) >= 2;
  if (!local) pts.forEach(p => { p[1] = 1; });
  pts.sort((a, b) => a[0] - b[0]);
  const half = pts.reduce((s, p) => s + p[1], 0) / 2;
  let acc = 0, med = pts[pts.length - 1][0];
  for (const [m, w] of pts) { acc += w; if (acc >= half) { med = m; break; } }
  SESSLEN = {med, word: local ? timeWord(d.getHours(), wk) : "", n: xs.length};
}
SCORE_HOOKS.push((g, add) => {
  if (!SESSLEN || TN().time !== "any") return;   // the Tonight bar wins when you've set a time
  const fit = sessionFit(g); if (Math.abs(fit) < 0.15) return;
  const dir = clamp(Math.log2(75 / SESSLEN.med), -1, 1); if (Math.abs(dir) < 0.25) return;
  const when = SESSLEN.word ? " " + SESSLEN.word : "", len = fmtMin(SESSLEN.med);
  add("mood", 2 ** (0.45 * fit * dir), dir > 0
    ? (fit > 0 ? `⏱️ Fits your usual ~${len} sessions${when}` : `⏱️ Long for your usual ~${len} sessions${when}`)
    : (fit < 0 ? `⏱️ You usually play ~${len}${when}: room for a big one` : `⏱️ Short for your usual ~${len} sessions${when}`));
});
SCORE_HOOKS.push((g, add) => {
  if (MOOD || SESSLEN || TN().time !== "any") return;
  const fit = sessionFit(g); if (Math.abs(fit) < 0.2) return;
  const d = new Date(), h = d.getHours(), wk = d.getDay() % 6 === 0;
  if (h >= 23 || h < 5) add("mood", 2 ** (0.3 * fit), fit > 0 ? "🌙 It's late: something you can put down" : "🌙 It's late for a long one");
  else if (wk && h >= 10 && h < 20) add("mood", 2 ** (-0.25 * fit), fit < 0 ? "☀️ Weekend: time for something big" : "☀️ Weekend: could go bigger");
  else if (!wk && h >= 18) add("mood", 2 ** (0.2 * fit), fit > 0 ? "🌆 Weeknight: nice and quick" : "🌆 Weeknight: that's a long one");
});
TN_MOODS.controller = {ic: "🎮", name: "Controller", tags: ["Full controller support", "Partial Controller Support"]};

/* ================================================================ 🃏 WILDCARDS
   Every game keeps a slice of pure luck (φ/N). If most of a pick's chance
   came from that slice, it's a wildcard and the card says so.          */
let WILD = {appid: null, share: 0};
on("chosen", (g, p) => {
  const share = p && POOL.length ? Math.min(1, ODDS_PHI / POOL.length / p) : 0;
  WILD = {appid: g.appid, share};
  if (share >= 0.5) cnt("wildcards", 1);
});
on("resultHeadline", g => WILD.appid === g.appid && WILD.share >= 0.5 && currentP != null
  ? `<div class="wildpill" title="Every game always keeps a small slice of pure luck, so nothing is ever locked out. This pick came mostly from that slice.">🃏 Wildcard! ${Math.round(WILD.share * 100)}% luck</div>` : "");

/* ================================================================ ↩ GO BACK
   Rerolling remembers what it changed (the skip, tag momentum, mood,
   acceptance stats, auto-tune). Go back undoes all of it.             */
const BACK = [];
let REROLL_FEAT = null;
on("beforePick", kind => {
  if (kind !== "reroll" || !current || view !== "game") return true;
  const g = current;
  BACK.push({appid: g.appid, p: currentP, sig: PREFS.signals[g.appid] ? {...PREFS.signals[g.appid]} : null,
    tagSig: clone(PREFS.tagSig || {}), sess: clone(PREFS.sess || {}), bandit: clone(PREFS.bandit || {}),
    tune: clone(tuneState().g), n: tuneState().n, streak: C().rerollStreak});
  if (BACK.length > 10) BACK.shift();
  REROLL_FEAT = [g.appid, tuneFeatures(g)];   // features *before* the skip is recorded
  return true;
});
on("reroll", g => {
  if (REROLL_FEAT && REROLL_FEAT[0] === g.appid) { tuneStep(tuneAvg(), REROLL_FEAT[1], TUNE_ETA * 0.5); renderTuneBadges(); }
  REROLL_FEAT = null;
});
function goBack() {
  const s = BACK.pop(); if (!s) return toast("Nothing to go back to :3");
  const g = BYID.get(s.appid); if (!g) return goBack();
  if (s.sig) PREFS.signals[s.appid] = s.sig; else delete PREFS.signals[s.appid];
  Object.assign(PREFS, {tagSig: s.tagSig, sess: s.sess, bandit: s.bandit});
  Object.assign(tuneState(), {g: s.tune, n: s.n});
  C().rerollStreak = s.streak;
  cnt("goback", 1); savePrefs(); computeOdds();
  show(g, s.p, false); renderTuneBadges(); renderMixPreview();
  if (tab === "odds" || tab === "matches") renderList();
  toast(`↩ Back to ${g.name}, skip undone`); sfx("pop"); checkTrophies();
}
on("resultActions", g => {
  const b = BACK[BACK.length - 1], prev = b && b.appid !== g.appid && BYID.get(b.appid);
  return prev ? `<button class="btn ghost" data-act="goback" title="Back to ${esc(prev.name)} (B)">↩ Go back</button>` : "";
});

/* ================================================================ 🧠 SMART FILTERS */
DEFAULT_FILTERS.smart = {};
let SMART_HIST = new Set();
const SMART = [
  ["queued",    "📌 In my queue",       g => inQueue(g.appid)],
  ["next",      "📚 Next in a series",  g => { const s = seriesStatus(g); return !!s && s.kind === "next"; }],
  ["unfinished","🧩 Unfinished",        g => g.median_playtime > 0 && g.playtime >= 30 && g.playtime / g.median_playtime < 0.5],
  ["finished",  "🏁 Probably finished", g => g.median_playtime > 0 && g.playtime / g.median_playtime >= 1.2],
  ["dropped",   "🕸️ Started & dropped", g => g.playtime >= 30 && g.playtime < 180 && g.last_played > 0 && NOW() - g.last_played > 90 * DAY],
  ["loved",     "💖 Loved",             g => getVote("g", g.appid) >= 2 || favSet.has(g.appid) || (((PREFS.enjoy || {})[g.appid] || {}).v || 0) >= 1.5],
  ["winners",   "🥊 Matchup winners",   g => { const e = (PREFS.elo || {})[g.appid]; return !!e && e.w + e.l >= 2 && eloEff(e) >= 1520; }],
  ["fresh",     "🆕 Never came up",     g => !(PREFS.shownAt || {})[g.appid] && !PREFS.seen[g.appid] && !SMART_HIST.has(g.appid)],
  ["week",      "📅 Played this week",  g => g.last_played > 0 && NOW() - g.last_played < 7 * DAY],
  ["rated",     "😍 Rated a session",   g => !!(PREFS.enjoy || {})[g.appid]],
  ["noted",     "📝 Has a note",        g => !!(PREFS.notes || {})[g.appid]],
];
const SMART_FN = Object.fromEntries(SMART.map(([k, , fn]) => [k, fn]));
FILTER_HOOKS.push((g, skip) => {
  const S = F.smart; if (skip === "smart" || !S) return true;
  let want = false, hit = false;
  for (const [k, v] of Object.entries(S)) {
    const fn = SMART_FN[k]; if (!fn) continue;
    const yes = fn(g);
    if (v < 0 && yes) return false;
    if (v > 0) { want = true; if (yes) hit = true; }
  }
  return !want || hit;
});
const _apply = apply;
apply = function (o) {
  SMART_HIST = new Set(PREFS.history.map(h => h.appid));
  try { buildSeries(); } catch (e) { console.error(e); }
  return _apply(o);
};
const _renderFilters = renderFilters;
renderFilters = function () {
  _renderFilters();
  F.smart = F.smart || {};
  const counts = new Map();
  for (const g of LIB) { if (!matches(g, "smart")) continue; for (const [k, , fn] of SMART) if (fn(g)) counts.set(k, (counts.get(k) || 0) + 1); }
  const shown = SMART.filter(([k]) => counts.get(k) || F.smart[k]);
  $("#fSmart").innerHTML = shown.map(([k, label]) => `<button class="chip ${F.smart[k] > 0 ? "inc" : F.smart[k] < 0 ? "exc" : ""}" data-tri="smart" data-v="${k}">${label}<span class="c">${counts.get(k) || 0}</span></button>`).join("")
    || `<span class="dim" style="font-size:12.5px;font-weight:700">These fill in as you play, vote and queue games.</span>`;
};

/* ================================================================ 🎮 PLAY SESSIONS
   Every 15 s the app asks Steam which game is running. When one starts it's
   logged as played; when it stops, the session length is saved, the cat
   asks how it was, and the library is re-read for the new playtime.     */
let LIVE_LAST_SAVE = 0;
async function liveTick() {
  let r = null;
  try { r = await api("/api/running"); } catch { return; }
  const L = PREFS.liveSession, now = nowS();
  const id = r && r.appid && BYID.has(r.appid) ? r.appid : 0;
  if (L && L.appid !== id) liveEnd(L, now);
  if (id && (!L || L.appid !== id)) liveStart(BYID.get(id), now);
  else if (id && L) { L.seen = now; if (now - LIVE_LAST_SAVE > 60) { LIVE_LAST_SAVE = now; savePrefs(); } }
  if (PREFS.liveSession || L) renderBanners();
  showRatePrompt();
}
function liveStart(g, now) {
  PREFS.liveSession = {appid: g.appid, start: now, seen: now};
  const fresh = logPlayed(g, "auto");
  const e = (PREFS.played || []).find(p => p.appid === g.appid && now - p.t < 3 * 3600);
  if (e) e.live = 1;
  if (fresh) { toast(`🎮 ${g.name} is running, have fun! :3`); if (view === "game" && current && current.appid === g.appid) renderResult(); }
  cnt("sessions", 1); LIVE_LAST_SAVE = now; savePrefs(); checkTrophies();
  emit("sessionStart", g);
}
function liveEnd(L, now) {
  delete PREFS.liveSession;
  const end = Math.min(now, (L.seen || L.start) + 60), minutes = Math.max(1, Math.round((end - L.start) / 60));
  const e = (PREFS.played || []).find(p => p.appid === L.appid && p.t >= L.start - 3 * 3600 && p.t <= end + 60);
  if (e) e.minutes = Math.max(e.minutes || 0, minutes);
  if (minutes >= 180) cnt("marathon", 1);
  const g = BYID.get(L.appid);
  if (g && minutes >= (STATUS.demo ? 1 : 5)) {
    PREFS.rateQ = [...rateQ().filter(x => x.appid !== g.appid), {appid: g.appid, t: e ? e.t : L.start, minutes}].slice(-5);
  }
  savePrefs(); checkTrophies();
  emit("sessionEnd", g, minutes);
  setTimeout(rescanLibrary, STATUS.demo ? 300 : 8000);   // give Steam a moment to write the new playtime
}
async function rescanLibrary() {
  try {
    STATUS = await api("/api/rescan", {});
    await loadLibrary(); apply({keepGrid: true}); renderBanners();
    if (view === "game") renderResult();
  } catch (e) { console.error("rescan", e); }
}
on("banners", () => {
  const L = PREFS.liveSession, g = L && BYID.get(L.appid); if (!g) return "";
  const m = (NOW() - L.start) / 60;
  return `<div class="banner live"><span class="livedot"></span><span>🎮 <b>Now playing</b> ${esc(g.name)} <span class="dim">· ${m < 1 ? "just started" : fmtMin(m)}</span></span>
    <span class="spacer"></span><span class="dim">${esc(catNameOr())} will ask how it went</span></div>`;
});

/* ---------------------------------------------------------- "how was it?" */
function rateQ() { return (PREFS.rateQ = (PREFS.rateQ || []).filter(x => NOW() - x.t < 3 * DAY && BYID.has(x.appid))); }
function showRatePrompt() {
  if ($("#rateCard") || document.visibilityState !== "visible" || document.querySelector("dialog[open]")) return;
  const it = rateQ()[0]; if (!it) return;
  const g = BYID.get(it.appid);
  const e = (PREFS.played || []).find(p => p.appid === it.appid && Math.abs(p.t - it.t) < 6 * 3600);
  const mins = Math.max(it.minutes || 0, (e && e.minutes) || 0);
  const el = document.createElement("div");
  el.id = "rateCard"; el.className = "ratecard";
  el.innerHTML = `${thumb(g)}<div class="rc-b"><small>${mins ? `You played for ${fmtMin(mins)}` : "You played"}</small><b>How was ${esc(g.name)}?</b>
    <div class="rc-opts">${RATE_OPTS.map(([v, ic, l]) => `<button data-rate="${v}" title="${l}">${ic}<span>${l}</span></button>`).join("")}</div></div>
    <button class="rc-x" data-rate="skip" title="Not now">✕</button>`;
  el.onclick = ev => {
    const b = ev.target.closest("[data-rate]"); if (!b) return;
    PREFS.rateQ = rateQ().filter(x => x !== it);
    if (b.dataset.rate !== "skip") {
      const v = +b.dataset.rate;
      rateSession(it, v);
      toast(v >= 2 ? "Yay! The cat will remember that 😍" : v > 0 ? "Noted :3" : v === 0 ? "Fair enough 😐" : "Noted, less of that one for a while 😴");
      sfx(v > 0 ? "up" : "pop"); if (v >= 2) celebrate(b, false);
    } else savePrefs();
    el.classList.add("out"); setTimeout(() => { el.remove(); showRatePrompt(); }, 350);
  };
  document.body.appendChild(el); sfx("pop");
}
function rateSession(it, v) {
  const g = BYID.get(it.appid), J = PREFS.enjoy = PREFS.enjoy || {};
  const o = J[it.appid] || {v: 0, n: 0, t: nowS()}, n = o.n * decay(o.t, 180);
  o.v = Math.round((o.v * n + v) / (n + 1) * 100) / 100; o.n = Math.round((n + 1) * 100) / 100; o.t = nowS();
  J[it.appid] = o;
  const e = (PREFS.played || []).find(p => p.appid === it.appid && Math.abs(p.t - it.t) < 6 * 3600);
  if (e) e.rate = v;
  if (g && PREFS.learn) { learnTags(g, 0.35 * v); sessNudge(g, 0.25 * v); }
  TASTE_KEY = ""; cnt("ratings", 1);
  savePrefs(); computeOdds(); checkTrophies();
  if (view === "game" && current && current.appid === it.appid) renderResult();
  if (tab === "history") renderList();
}

/* ---------------------------------------------------------- plays the app didn't see
   Each time the library loads, playtime is compared with a snapshot. Any game
   that gained 5+ minutes was played (maybe launched straight from Steam), so it's
   logged as of when Steam says it was last played. The very first time, the
   last 4 months of "last played" dates seed the calendar and the ⏰ factor.  */
function snapDiff() {
  if (!LIB.length) return;
  const S = PREFS.ptSnap, now = nowS(), cur = {};
  for (const g of LIB) if (g.playtime || g.last_played) cur[g.appid] = [g.playtime, g.last_played || 0];
  if (!S || !S.m) { PREFS.ptSnap = {t: now, m: cur}; backfillPlays(); savePrefs(); return; }
  let found = 0;
  for (const g of LIB) {
    const old = S.m[g.appid] || [0, 0], dm = g.playtime - old[0];
    if (dm < 5) continue;
    const ex = (PREFS.played || []).find(e => e.appid === g.appid && e.t >= S.t - 3 * 3600);
    if (ex) { ex.minutes = Math.max(ex.minutes || 0, dm); continue; }
    const pt = g.playtime, lp = g.last_played;
    g.playtime = old[0]; g.last_played = old[1];   // log it as things stood before this session
    let ok = false;
    try { ok = logPlayed(g, "steam"); } finally { g.playtime = pt; g.last_played = lp; }
    if (ok) { const e = PREFS.played[0]; e.t = lp && lp > S.t - 3600 ? Math.min(now, lp) : now; e.minutes = dm; found++; }
  }
  if (found) {
    PREFS.played.sort((a, b) => b.t - a.t);
    setTimeout(() => toast(`🎮 Spotted ${found} play session${found === 1 ? "" : "s"} from Steam and added ${found === 1 ? "it" : "them"} to your log`), 1200);
  }
  PREFS.ptSnap = {t: now, m: cur};
  savePrefs();
}
function backfillPlays() {
  const P = PREFS.played = PREFS.played || [], cut = NOW() - 120 * DAY;
  let n = 0;
  for (const g of LIB) {
    if (!g.playtime || !g.last_played || g.last_played < cut || g.last_played > NOW() + 3600) continue;
    if (P.some(e => e.appid === g.appid && Math.abs(e.t - g.last_played) < DAY)) continue;
    P.push({appid: g.appid, t: g.last_played, how: "steam", backfill: true, picked: false, hours: Math.round(g.playtime / 6) / 10, last: 0});
    n++;
  }
  P.sort((a, b) => b.t - a.t); PREFS.played = P.slice(0, 500);
  if (n) setTimeout(() => toast(`📅 Found ${n} recent play${n === 1 ? "" : "s"} in Steam's records, so your calendar and “Right now” start with real data`), 1800);
}
const _loadLibrary = loadLibrary;
loadLibrary = async function () {
  await _loadLibrary();
  try { snapDiff(); } catch (e) { console.error("snapshot", e); }
};
// quests only count plays from after you started using the app
const _weekQuests = weekQuests;
weekQuests = function () {
  const all = PREFS.played;
  PREFS.played = (all || []).filter(e => !e.backfill);
  try { return _weekQuests(); } finally { PREFS.played = all; }
};

/* ================================================================ 🥊 THIS OR THAT
   Ten quick "which would you rather?" rounds. To learn the most per answer
   it shows two varied games the cat can't decide between (closest odds). */
let TOT = null;
function totCard(g, k) {
  return `<button class="sd-card tot-card" data-tot="${k}">${thumb(g)}<b>${esc(g.name)}</b>
    <span class="muted">${fmtHours(g.playtime)}${g.review_pct != null ? " · " + g.review_pct + "% positive" : ""}${g.installed ? " · installed" : ""}</span>
    ${g.tags.length ? `<span class="dim">${g.tags.slice(0, 4).map(esc).join(" · ")}</span>` : ""}</button>`;
}
function totPair() {
  const cands = sample(Math.min(5, POOL.length), g => !TOT.used.has(g.appid), 0.6);
  if (cands.length < 2) return sample(2, null, 0.6);
  let best = null, bd = Infinity;
  for (let i = 0; i < cands.length; i++) for (let j = i + 1; j < cands.length; j++) {
    const pi = ODDS.get(cands[i].appid) || 1e-9, pj = ODDS.get(cands[j].appid) || 1e-9;
    const d = Math.abs(Math.log(pi / pj)) + 0.5 * jaccard(cands[i], cands[j]);
    if (d < bd) { bd = d; best = [cands[i], cands[j]]; }
  }
  return Math.random() < 0.5 ? best : best.reverse();
}
function thisOrThat() {
  if (spinning) return;
  if (POOL.length < 3) return toast("Need at least 3 games in the hat for This or That!");
  TOT = {round: 0, total: 10, wins: [], skips: 0, used: new Set(), pair: null};
  const d = $("#totDlg"); if (!d.open) d.showModal();
  sfx("mode"); totNext();
}
function totNext() {
  if (TOT.round >= TOT.total) return totSummary();
  TOT.pair = totPair(); TOT.pair.forEach(g => TOT.used.add(g.appid));
  $("#totTitle").textContent = `🥊 This or That · ${TOT.round + 1} of ${TOT.total}`;
  $("#totBody").innerHTML = `<div class="sd-vs">${totCard(TOT.pair[0], 0)}<div class="vs">OR</div>${totCard(TOT.pair[1], 1)}</div>
    <div class="tot-foot"><div class="tot-dots">${Array.from({length: TOT.total}, (_, i) => `<i class="${i < TOT.round ? "done" : i === TOT.round ? "now" : ""}"></i>`).join("")}</div>
      <button class="btn small ghost" data-tot="skip">Can't decide (↓)</button></div>
    <div class="hint" style="text-align:center">Which would you rather play right now? Click one, or use ← / →. Every answer teaches the cat :3</div>`;
  swapCats();
}
function totChoose(k) {
  if (!TOT || !TOT.pair) return;
  const [a, b] = TOT.pair;
  if (k === 0 || k === 1) { const w = k ? b : a, l = k ? a : b; emit("duel", w, l, "tot"); TOT.wins.push([w, l]); }
  else TOT.skips++;
  sfx("pop");
  TOT.pair = null; TOT.round++; cnt("tot", 1);
  computeOdds(); savePrefs(); checkTrophies();
  totNext();
}
function totSummary() {
  const sc = new Map();
  for (const [w, l] of TOT.wins) {
    for (const t of specificTags(w).slice(0, 5)) sc.set(t, (sc.get(t) || 0) + 1);
    for (const t of specificTags(l).slice(0, 5)) sc.set(t, (sc.get(t) || 0) - 1);
  }
  const into = [...sc].filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x[0]);
  const meh = [...sc].filter(x => x[1] < 0).sort((a, b) => a[1] - b[1]).slice(0, 3).map(x => x[0]);
  const n = TOT.wins.length;
  $("#totTitle").textContent = "🥊 Round over!";
  $("#totBody").innerHTML = `<div class="tot-sum">
    <div class="tot-big">${n} choice${n === 1 ? "" : "s"} made${TOT.skips ? `, ${TOT.skips} skipped` : ""} 🎉</div>
    ${into.length ? `<div>Right now you're into <b>${into.map(esc).join(", ")}</b>${meh.length ? `, and not so much ${meh.map(esc).join(", ")}` : ""}.</div>` : ""}
    ${n ? `<div class="chips" style="justify-content:center">${TOT.wins.map(([w]) => `<span class="chip inc">${esc(w.name)}</span>`).join("")}</div>` : ""}
    <div class="hint">Your answers feed the matchup ratings, the auto-tuner and your right-now mood. The odds are already updated.</div>
    <div class="actions" style="justify-content:center"><button class="btn primary" data-tot="pick">🎲 Pick a game now</button>
      <button class="btn" data-tot="again">🔁 10 more</button><button class="btn ghost" data-tot="close">Done</button></div></div>`;
  TOT.pair = null;
  swapCats(); sfx("win"); setTimeout(() => celebrate($(".tot-big"), true), 60);
}

/* ================================================================ 🎲 ODDS TAB, now with reasons + a simulation */
function oddsWhy(g) {
  return score(g, true).parts.filter(x => Math.abs(Math.log(x.x)) > 0.05)
    .sort((a, b) => Math.abs(Math.log(b.x)) - Math.abs(Math.log(a.x))).slice(0, 2)
    .map(x => `<span class="ow ${x.x >= 1 ? "up" : "dn"}">${esc(x.label)} ${mult(x.x)}</span>`).join("");
}
renderOdds = function (el) {
  const rows = POOL.map(g => [g, ODDS.get(g.appid)]).sort((a, b) => b[1] - a[1]);
  if (!rows.length) { el.innerHTML = `<div class="list-empty">Nothing in the hat :(</div>`; return; }
  const max = rows[0][1], T = tuneState();
  const row = ([g, p], i) => `<div class="orow" data-id="${g.appid}"><span class="rk">${i + 1}</span>${thumb(g)}<span class="nm">${esc(g.name)}<span class="owhy">${oddsWhy(g)}</span></span>
    <div class="obar" style="max-width:none"><i style="width:${(p / max * 100).toFixed(1)}%"></i></div><span class="pc">${pct(p)}</span>${meter("g", g.appid, "sm")}</div>`;
  const top = rows.slice(0, 40), tail = rows.length > 48 ? rows.slice(-8) : [];
  const tuned = T.on ? Object.entries(T.g).filter(([, v]) => Math.abs(v) >= 0.03) : [];
  el.innerHTML = `<div class="explain">🔮 These are the real odds for your next pick, from your <b>votes</b>, the <b>vibe mixer</b>, what the cat has <b>learned</b>, and a sprinkle of <b>chaos</b>.
    Even the longest shot has a <b>${pct(rows[rows.length - 1][1])}</b> chance, so nothing is ever fully locked out (use “Never suggest” for that).
    Right now it's like picking from ~<b>${Math.round(EFF).toLocaleString()}</b> games.
    ${BALANCE.tau < 0.995 ? `<br>⚖️ <b>Auto-balance</b> is softening the odds a little (to ${Math.round(BALANCE.tau * 100)}% strength) so a few big boosts don't hog the hat. Without it, it'd be like picking from only ~${Math.max(1, Math.round(BALANCE.raw))}.` : ""}
    ${tuned.length ? `<br>🤖 <b>Auto-tune</b> has adjusted ${tuned.length} slider${tuned.length === 1 ? "" : "s"} from ${T.n} of your choices.` : ""}</div>
    <div class="simbox" id="simBox"><button class="btn small" id="simBtn">🔮 Simulate 1,000 picks</button><span class="hint">What would 1,000 picks with these exact odds look like?</span></div>
    <div class="orows">${top.map(row).join("")}</div>
    ${tail.length ? `<div class="osec">Long shots 🐢</div><div class="orows">${tail.map((r, j) => row(r, rows.length - tail.length + j)).join("")}</div>` : ""}`;
};
function simulatePicks(n = 1000) {
  const rows = POOL.map(g => [g, ODDS.get(g.appid) || 0]), cum = [];
  let s = 0; for (const r of rows) { s += r[1]; cum.push(s); }
  const hits = new Map();
  for (let i = 0; i < n; i++) {
    const x = Math.random() * s; let lo = 0, hi = cum.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < x) lo = mid + 1; else hi = mid; }
    hits.set(lo, (hits.get(lo) || 0) + 1);
  }
  const all = [...hits].sort((a, b) => b[1] - a[1]);
  const rarest = all.reduce((best, h) => !best || rows[h[0]][1] < rows[best[0]][1] ? h : best, null);
  cnt("sims", 1); checkTrophies();
  return {n, s, unique: hits.size, total: rows.length, once: all.filter(h => h[1] === 1).length,
    top: all.slice(0, 10).map(([i, c]) => ({g: rows[i][0], c, exp: rows[i][1] / s * n})), rare: rarest && {g: rows[rarest[0]][0], p: rows[rarest[0]][1] / s, c: rarest[1]}};
}
function renderSim() {
  const r = simulatePicks(), mx = r.top.length ? r.top[0].c : 1;
  $("#simBox").innerHTML = `<div class="simres">
    <div class="simhead"><b>🔮 1,000 pretend picks</b><button class="btn small ghost" id="simBtn">🔁 Again</button></div>
    <div class="simsum"><b>${r.unique.toLocaleString()}</b> different games came up (of ${r.total.toLocaleString()} in the hat). ${r.once.toLocaleString()} came up just once.
      ${r.rare ? `Luckiest long shot: <b>${esc(r.rare.g.name)}</b>, ${pct(r.rare.p)} odds, came up ${r.rare.c}×.` : ""}</div>
    ${r.top.map(t => `<div class="brow" title="Expected about ${t.exp.toFixed(1)}"><span class="bl">${esc(t.g.name)}</span><div class="bt"><i style="width:${(t.c / mx * 100).toFixed(1)}%"></i><em style="left:${Math.min(100, t.exp / mx * 100).toFixed(1)}%"></em></div><span class="bv">${t.c}×</span></div>`).join("")}
    <div class="hint">Bars are how often each game came up; the little line is what the odds expect. Luck wobbles it a bit every run.</div></div>`;
  sfx("win");
}

/* ================================================================ 📜 HISTORY TIMELINE: picks and plays together */
TABS.history = el => {
  const items = [];
  for (const h of PREFS.history) items.push({t: h.t, kind: "pick", appid: h.appid});
  for (const e of PREFS.played || []) items.push({t: e.t, kind: "play", appid: e.appid, e});
  const rows = items.filter(x => BYID.has(x.appid)).sort((a, b) => b.t - a.t).slice(0, 200);
  if (!rows.length) { el.innerHTML = `<div class="list-empty">Games you get picked and play will show up here :3</div>`; return; }
  const today = ymd(new Date()), yest = ymd(new Date(Date.now() - 864e5));
  let html = "", lastDay = "";
  for (const x of rows) {
    const d = new Date(x.t * 1000), k = ymd(d), g = BYID.get(x.appid);
    if (k !== lastDay) { lastDay = k; html += `<div class="tl-day">${k === today ? "Today" : k === yest ? "Yesterday" : d.toLocaleDateString(undefined, {weekday: "long", month: "short", day: "numeric"})}</div>`; }
    const time = d.toLocaleTimeString(undefined, {hour: "numeric", minute: "2-digit"});
    if (x.kind === "pick") {
      html += `<div class="hrow tl-pick" data-id="${g.appid}">${thumb(g)}<span class="tl-ic">🎲</span><b>${esc(g.name)}</b><span class="muted">picked for you</span><span class="dim tl-t">${time}</span></div>`;
    } else {
      const e = x.e, r = RATE_OPTS.find(o => o[0] === e.rate);
      const how = e.backfill ? "from Steam's records" : e.how === "steam" ? "spotted in your Steam playtime" : e.how === "auto" ? "noticed while it ran" : e.how === "run" ? "launched from here" : e.how === "install" ? "installed from here" : "logged by you";
      html += `<div class="hrow tl-play" data-id="${g.appid}">${thumb(g)}<span class="tl-ic">🎮</span><b>${esc(g.name)}</b>
        <span class="muted">played${e.minutes ? " " + fmtMin(e.minutes) : ""} · ${how}${e.picked ? " · 🐱 the cat's pick" : ""}</span>${r ? `<span class="tl-r" title="${r[2]}">${r[1]}</span>` : ""}<span class="dim tl-t">${e.backfill ? "" : time}</span></div>`;
    }
  }
  const nP = PREFS.history.length, nL = (PREFS.played || []).length;
  el.innerHTML = `<div class="listbar">${nP} pick${nP === 1 ? "" : "s"} · ${nL} play${nL === 1 ? "" : "s"}<span class="spacer"></span>
      <button class="btn small danger" data-clear-what="history">🧹 Clear pick history</button><button class="btn small danger" data-clear-what="played">🧹 Clear play log</button></div>
    <div class="hist tl">${html}</div>`;
};

/* ================================================================ 🧠 what the cat tunes (Taste tab) */
const _learnedHTML = learnedHTML;
learnedHTML = function () {
  const T = tuneState(), bits = [], name = k => (FACTORS.find(f => f.k === k) || {name: k}).name;
  const gains = Object.entries(T.on ? T.g : {}).filter(([, v]) => Math.abs(v) >= 0.03).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  if (gains.length) bits.push(`<div class="hint" style="margin:0 0 6px">🤖 Auto-tune, from ${T.n} of your choices:</div>
    <div class="chips">${gains.slice(0, 8).map(([k, v]) => `<span class="chip tg ${v > 0 ? "up" : "dn"}">${esc(name(k))} ${mult(Math.exp(v))}</span>`).join("")}</div>`);
  if (SESSLEN) bits.push(`<div class="hint" style="margin:10px 0 0">⏱️ Your play sessions${SESSLEN.word ? " " + SESSLEN.word : ""} usually last about <b>${fmtMin(SESSLEN.med)}</b> (from ${SESSLEN.n} timed sessions).</div>`);
  const rated = Object.entries(PREFS.enjoy || {}).filter(([id, j]) => BYID.has(+id) && j.v >= 1).sort((a, b) => b[1].v - a[1].v).slice(0, 6);
  if (rated.length) bits.push(`<div class="hint" style="margin:10px 0 6px">😍 Sessions you loved:</div><div class="chips">${rated.map(([id]) => `<span class="chip inc">${esc(BYID.get(+id).name)}</span>`).join("")}</div>`);
  const base = _learnedHTML();
  return bits.length ? base + `<div class="tsec"><h3>🤖 How the cat tunes itself</h3>${bits.join("")}</div>` : base;
};

/* ================================================================ more trophies */
TROPHIES.push(
  {id: "tot25",     ic: "💞", name: "Speed dater",            desc: "Play 25 rounds of This or That",              test: c => (c.tot || 0) >= 25},
  {id: "tuned",     ic: "🤖", name: "Fine-tuned",             desc: "Let auto-tune learn from 20 of your choices", test: () => ((PREFS.autotune || {}).n || 0) >= 20},
  {id: "champ1650", ic: "🥇", name: "Undisputed champ",       desc: "Get a game to a 1650 matchup rating",         test: () => Object.values(PREFS.elo || {}).some(e => e.r >= 1650)},
  {id: "watched",   ic: "👀", name: "The cat is watching",    desc: "Let the cat notice 5 play sessions",          test: c => (c.sessions || 0) >= 5},
  {id: "marathon",  ic: "🏃", name: "Marathon",               desc: "Play one game for 3 hours straight",          test: c => (c.marathon || 0) >= 1},
  {id: "critic",    ic: "🧐", name: "Tough critic",           desc: "Rate 10 play sessions",                       test: c => (c.ratings || 0) >= 10},
  {id: "goback",    ic: "↩️", name: "Second thoughts",        desc: "Go back to a game you rerolled",              test: c => (c.goback || 0) >= 1},
  {id: "wildcard",  ic: "🃏", name: "Wild card",              desc: "Get a pick that was mostly luck",             test: c => (c.wildcards || 0) >= 1},
  {id: "simulate",  ic: "📈", name: "Statistically speaking", desc: "Simulate 1,000 picks in the Odds tab",        test: c => (c.sims || 0) >= 1},
);

/* ================================================================ wiring */
on("beforeOdds", () => { TUNE_AVG = null; buildSessLen(); });
on("duel", (w, l) => {
  const fw = tuneFeatures(w), fl = tuneFeatures(l);   // before the ratings move
  eloUpdate(w, l); tuneStep(fw, fl); renderTuneBadges();
});
on("logged", (g, e) => { if (e.picked && !e.backfill) { tuneStep(tuneFeatures(g), tuneAvg()); renderTuneBadges(); } });
on("action", a => { if (a === "goback") goBack(); });
on("key", e => {
  const k = e.key.toLowerCase();
  if (k === "v") thisOrThat();
  else if (k === "b") goBack();
  else if (k === "r") $('#result [data-act="reroll"]')?.click();   // "Nah, another"
});
on("cleared", what => {
  if (what === "learning" || what === "everything") {
    delete PREFS.elo; delete PREFS.enjoy;
    PREFS.autotune = {on: what === "everything" ? true : tuneState().on, g: {}, n: 0};
    TASTE_KEY = "";
  }
  if (what === "played" || what === "everything") { delete PREFS.liveSession; PREFS.rateQ = []; $("#rateCard")?.remove(); }
  if (what === "history" || what === "everything") BACK.length = 0;
  renderTuneBadges();
});

// DOM that has to exist before init() binds things
(() => {
  $("#fTags").closest(".fgroup").insertAdjacentHTML("beforebegin", `<div class="fgroup" id="smartGroup">
    <div class="fhead">Smart filters<span class="spacer"></span><button class="clr" data-clear="smart">Clear</button></div>
    <div class="chips" id="fSmart"></div><div class="hint">Click once to only show these, twice to hide them.</div></div>`);
  $("#showdownBtn").insertAdjacentHTML("afterend", `<button class="btn" id="totBtn" title="Quick rounds of “which would you rather?”. Teaches the cat fast (V)">🥊 This or That</button>`);
  $(".keys").insertAdjacentHTML("beforeend", `<span class="kbd2">R</span><span>Nah, another (reroll)</span><span class="kbd2">B</span><span>Go back to the game you just rerolled</span><span class="kbd2">V</span><span>This or That</span>`);
  document.body.insertAdjacentHTML("beforeend", `<dialog id="totDlg" class="sd-dlg">
    <div class="dh"><svg class="cat"><use href="#cat"/></svg><h3 id="totTitle">This or That</h3><button class="icon-btn" data-tot-close>✕</button></div>
    <div class="db" id="totBody"></div></dialog>`);
})();

on("init", () => {
  tuneState();
  $("#totBtn").onclick = thisOrThat;
  $("#totDlg").addEventListener("click", e => {
    if (e.target.closest("[data-tot-close]")) return $("#totDlg").close();
    const b = e.target.closest("[data-tot]"); if (!b) return;
    const v = b.dataset.tot;
    if (v === "0" || v === "1") totChoose(+v);
    else if (v === "skip") totChoose(-1);
    else if (v === "again") thisOrThat();
    else if (v === "close") $("#totDlg").close();
    else if (v === "pick") { $("#totDlg").close(); $("#main").scrollTo({top: 0, behavior: "smooth"}); pick(); }
  });
  $("#totDlg").addEventListener("keydown", e => {
    if (!TOT || !TOT.pair) return;
    if (e.key === "ArrowLeft") { e.preventDefault(); totChoose(0); }
    else if (e.key === "ArrowRight") { e.preventDefault(); totChoose(1); }
    else if (e.key === "ArrowDown" || e.key === " ") { e.preventDefault(); totChoose(-1); }
  });
  $("#mixer").addEventListener("change", e => {
    if (e.target.id === "tuneOn") { tuneState().on = e.target.checked; toast(e.target.checked ? "🤖 Auto-tune on" : "🤖 Auto-tune off: sliders work exactly as set"); }
    else if (e.target.id === "balOn") { PREFS.autobalance = e.target.checked; toast(e.target.checked ? "⚖️ Auto-balance on" : "⚖️ Auto-balance off"); }
    else return;
    savePrefs(); computeOdds(); renderTuneBadges(); renderMixPreview(); renderList(); if (view === "game") renderResult();
  });
  $("#mixer").addEventListener("click", e => {
    if (e.target.id !== "tuneReset") return;
    Object.assign(tuneState(), {g: {}, n: 0});
    savePrefs(); computeOdds(); renderTuneBadges(); renderMixPreview(); renderList(); if (view === "game") renderResult();
    toast("🤖 Auto-tune reset: every slider back to ×1");
  });
  // the choice you make out of 3 is a fair head-to-head against the other two
  $("#result").addEventListener("click", e => {
    const sl = e.target.closest(".sl"); if (!sl || view !== "shortlist") return;
    const win = BYID.get(+sl.dataset.id); if (!win) return;
    const fw = tuneFeatures(win);
    for (const x of shortlist) if (x.g.appid !== win.appid) { const fl = tuneFeatures(x.g); eloUpdate(win, x.g, 0.5); tuneStep(fw, fl); }
    renderTuneBadges(); savePrefs();
  }, true);
  $("#list").addEventListener("click", e => {
    if (e.target.id === "simBtn") { e.stopPropagation(); renderSim(); }
  }, true);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { liveTick(); showRatePrompt(); } });
  window.addEventListener("focus", showRatePrompt);
  setInterval(liveTick, 15000);
  setTimeout(liveTick, 1500);
});
