"use strict";
/* =====================================================================
   extras.js: played log, stats & trophies, game of the day, custom
   labels & notes, no take-backs, mystery box, showdown, backup, help.
   ===================================================================== */

/* ---------------------------------------------------------- counters */
const COUNTER_DEFAULTS = {picks: 0, rerolls: 0, rerollStreak: 0, maxRerollStreak: 0, played: 0, backlogPlayed: 0,
  mystery: 0, showdowns: 0, longshots: 0, owl: 0, gotdPlayed: 0, committed: 0, statsViewed: 0, modes: {}, flavors: {}};
function C() {
  const c = PREFS.counters = PREFS.counters || {};
  for (const [k, v] of Object.entries(COUNTER_DEFAULTS)) if (!(k in c)) c[k] = clone(v);
  return c;
}

/* ---------------------------------------------------------- trophies */
const allLabels = () => [...new Set(Object.values(PREFS.labels || {}).flat())];
const voteValues = () => Object.values(PREFS.votes).flatMap(b => Object.values(b));
const TROPHIES = [
  {id: "first",      ic: "🐣", name: "Hello world :3",        desc: "Make your first pick",                     test: c => c.picks >= 1},
  {id: "picks50",    ic: "🎯", name: "Professional decider",  desc: "Make 50 picks",                            test: c => c.picks >= 50},
  {id: "picks250",   ic: "👑", name: "Supreme decider",       desc: "Make 250 picks",                           test: c => c.picks >= 250},
  {id: "played1",    ic: "🎮", name: "Actually played it",    desc: "Play a game the cat picked",               test: c => c.played >= 1},
  {id: "slayer",     ic: "⚔️", name: "Backlog slayer",        desc: "Play 5 picked games you'd never played",   test: c => c.backlogPlayed >= 5},
  {id: "gremlin",    ic: "🌀", name: "Indecisive gremlin",    desc: "Reroll 10 times in a row",                 test: c => c.maxRerollStreak >= 10},
  {id: "romantic",   ic: "💘", name: "Hopeless romantic",     desc: "Give 10 things a LOVE <3 vote",            test: () => voteValues().filter(v => v === 3).length >= 10},
  {id: "picky",      ic: "🙅", name: "Picky eater",           desc: "Downvote 10 things",                       test: () => voteValues().filter(v => v < 0).length >= 10},
  {id: "champ",      ic: "🏆", name: "Champion crowned",      desc: "Finish a showdown",                        test: c => c.showdowns >= 1},
  {id: "curious",    ic: "🎁", name: "Curious cat",           desc: "Open 5 mystery boxes",                     test: c => c.mystery >= 5},
  {id: "longshot",   ic: "🍀", name: "Against all odds",      desc: "Get a game with under ¼ of the average odds", test: c => c.longshots >= 1},
  {id: "owl",        ic: "🦉", name: "Night owl",             desc: "Pick a game between midnight and 4 am",    test: c => c.owl >= 1},
  {id: "chaos",      ic: "🌪️", name: "Agent of chaos",        desc: "Try chaos mode",                           test: c => c.modes.chaos},
  {id: "goof",       ic: "🤡", name: "Certified goofball",    desc: "Try silly mode",                           test: c => c.modes.silly},
  {id: "zen",        ic: "🍵", name: "Inner peace",           desc: "Try chill mode",                           test: c => c.modes.chill},
  {id: "fashion",    ic: "💅", name: "Fashionista",           desc: "Try all 4 Catppuccin flavors",             test: c => Object.keys(c.flavors).length >= 4},
  {id: "labeler",    ic: "🏷️", name: "Label maker",           desc: "Make 5 of your own labels",                test: () => allLabels().length >= 5},
  {id: "kondo",      ic: "🧹", name: "Marie Kondo",           desc: "Hide 10 games",                            test: () => PREFS.hidden.length >= 10},
  {id: "daily",      ic: "🌞", name: "Daily devotee",         desc: "Play the game of the day",                 test: c => c.gotdPlayed >= 1},
  {id: "committed",  ic: "🔒", name: "No take-backs!",        desc: "Make a pick with No take-backs on",        test: c => c.committed >= 1},
  {id: "nerd",       ic: "🤓", name: "Number cruncher",       desc: "Peek at your stats",                       test: c => c.statsViewed >= 1},
];
const trophyQueue = [];
let trophyBusy = false;
function checkTrophies() {
  const c = C(), got = PREFS.trophies = PREFS.trophies || {};
  let changed = false;
  for (const t of TROPHIES) if (!got[t.id] && t.test(c)) { got[t.id] = Math.floor(NOW()); trophyQueue.push(t); changed = true; }
  if (changed) { savePrefs(); renderTrophyCount(); showTrophies(); }
}
async function showTrophies() {
  if (trophyBusy) return; trophyBusy = true;
  while (trophyQueue.length) {
    const t = trophyQueue.shift();
    const el = document.createElement("div");
    el.className = "trophy-pop";
    el.innerHTML = `<span class="ti">${t.ic}</span><div><small>Trophy unlocked!</small><b>${esc(t.name)}</b><span>${esc(t.desc)}</span></div>`;
    document.body.appendChild(el);
    sfx("trophy"); setTimeout(() => celebrate(el, false), 250);
    await sleep(3200);
    el.classList.add("out"); await sleep(400); el.remove();
  }
  trophyBusy = false;
}
function renderTrophyCount() {
  const n = Object.keys(PREFS.trophies || {}).length;
  $("#tAch").textContent = `${n}/${TROPHIES.length}`;
}

/* ---------------------------------------------------------- played log */
function pickedRecently(appid) { return PREFS.history.some(h => h.appid === appid && NOW() - h.t < DAY); }
function logPlayed(g, how) {
  PREFS.played = PREFS.played || [];
  const dup = PREFS.played.find(p => p.appid === g.appid && NOW() - p.t < 2 * 3600);
  if (dup) return false;
  PREFS.played.unshift({appid: g.appid, t: Math.floor(NOW()), how, picked: pickedRecently(g.appid), hours: Math.round(g.playtime / 6) / 10, last: g.last_played || 0});
  emit("logged", g, PREFS.played[0]);
  PREFS.played = PREFS.played.slice(0, 500);
  const c = C();
  c.played++; c.rerollStreak = 0;
  if (!g.playtime && pickedRecently(g.appid)) c.backlogPlayed++;
  const gd = gameOfTheDay(); if (gd && gd.g.appid === g.appid) c.gotdPlayed++;
  if (PREFS.commit && PREFS.commit.appid === g.appid) PREFS.commit.until = 0;   // you gave it a go: lock lifted
  learnTags(g, 0.8);
  savePrefs(); checkTrophies(); computeOdds();
  return true;
}
on("played", (g, how) => logPlayed(g, how));
on("resultActions", g => `<button class="btn" data-act="played" title="Log that you played it (P)">✅ I played it!</button>${lockPill()}`);
on("action", (a, g, b) => {
  if (a === "played") {
    if (logPlayed(g, "manual")) { toast(`Logged ${g.name} as played! good job :3`); sfx("up"); celebrate(b, false); renderResult(); }
    else toast("Already logged it recently ✨");
  }
  if (a === "breaklock") { PREFS.commit.until = 0; savePrefs(); toast("Lock broken… the cat is disappointed :c"); sfx("nope"); renderResult(); }
  if (a === "addlabel") addLabel(g);
});

/* ---------------------------------------------------------- picks, rerolls, modes, flavors */
let rerolling = false;
on("reroll", () => { const c = C(); c.rerolls++; c.rerollStreak++; c.maxRerollStreak = Math.max(c.maxRerollStreak, c.rerollStreak); rerolling = true; });
on("chosen", (g, p) => {
  const c = C();
  c.picks++;
  if (!rerolling) c.rerollStreak = 0;
  rerolling = false;
  if (p && POOL.length > 4 && p < 0.25 / POOL.length) c.longshots++;
  if (new Date().getHours() < 4) c.owl++;
  if (PREFS.commit && PREFS.commit.on) {
    PREFS.commit.until = NOW() + (PREFS.commit.minutes || 20) * 60; PREFS.commit.appid = g.appid; c.committed++;
  }
  savePrefs(); checkTrophies();
});
on("vote", () => checkTrophies());
on("hide", () => checkTrophies());
on("fxMode", m => { C().modes[m] = 1; checkTrophies(); });
const _applyTheme = applyTheme;
applyTheme = function (t) {
  _applyTheme(t);
  if (PREFS.counters !== undefined || PREFS.history) { C().flavors[document.documentElement.dataset.flavor] = 1; checkTrophies(); }
};

/* ---------------------------------------------------------- no take-backs */
function commitPrefs() { return (PREFS.commit = Object.assign({on: false, minutes: 20, until: 0, appid: null}, PREFS.commit || {})); }
function lockLeft() { const c = commitPrefs(); return c.on && c.until > NOW() ? Math.ceil((c.until - NOW()) / 60) : 0; }
function lockPill() {
  const m = lockLeft(); if (!m) return "";
  return `<span class="lockpill">🔒 No take-backs: ${m} min left <button class="linkbtn" data-act="breaklock">I really can't</button></span>`;
}
on("beforePick", kind => {
  const m = lockLeft(); if (!m) return true;
  const g = BYID.get(commitPrefs().appid);
  toast(`🔒 No take-backs! Give ${g ? g.name : "it"} a try first (${m} min left)`);
  sfx("nope"); if (fxMode() !== "chill") shake();
  return false;
});

/* ---------------------------------------------------------- game of the day */
function gameOfTheDay() {
  const d = new Date(), key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  const cands = LIB.filter(g => (g.type === "game" || g.type === "unknown") && !hidSet.has(g.appid)).sort((a, b) => a.appid - b.appid);
  if (!cands.length) return null;
  let h = 2166136261;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return {g: cands[(h >>> 0) % cands.length], key};
}
on("banners", () => {
  const x = gameOfTheDay();
  if (!x || PREFS.gotdHidden === x.key) return "";
  return `<div class="banner gotd"><span class="gi">🌞</span><span><b>Game of the day:</b> ${esc(x.g.name)} <span class="dim">· ${fmtHours(x.g.playtime)}</span></span><span class="spacer"></span>
    <button class="btn small" data-gotd="show">Show me</button><button class="linkbtn" data-gotd="hide" title="Hide until tomorrow">✕</button></div>`;
});

/* ---------------------------------------------------------- labels & notes */
on("resultExtra", g => {
  const labs = (PREFS.labels || {})[g.appid] || [];
  const note = (PREFS.notes || {})[g.appid] || "";
  return `<div class="labelrow"><span class="lbl">🏷️ My labels</span>
      ${labs.map(l => `<span class="labwrap">${tagChip("l", l)}<button class="unlabel" data-unlabel="${esc(l)}" title="Remove label">✕</button></span>`).join("")}
      <button class="chip addlabel" data-act="addlabel">+ add label</button></div>
    <textarea class="note" data-note="${g.appid}" rows="${note ? 2 : 1}" placeholder="📝 Notes: where you left off, who to play with, a reminder for future you…">${esc(note)}</textarea>`;
});
async function addLabel(g) {
  const dl = $("#labelList") || Object.assign(document.createElement("datalist"), {id: "labelList"});
  dl.innerHTML = allLabels().map(l => `<option value="${esc(l)}">`).join("");
  document.body.appendChild(dl);
  $("#nameInput").setAttribute("list", "labelList");
  const name = await askName(`Label “${g.name}”`, "");
  $("#nameInput").removeAttribute("list");
  if (!name) return;
  const l = name.slice(0, 32);
  PREFS.labels = PREFS.labels || {};
  const arr = PREFS.labels[g.appid] = PREFS.labels[g.appid] || [];
  if (!arr.includes(l)) arr.push(l);
  g.labels = arr;
  savePrefs(); checkTrophies(); apply({keepGrid: true}); renderResult();
  toast(`Labelled “${l}” 🏷️`); sfx("pop");
}
document.addEventListener("click", e => {
  const u = e.target.closest("[data-unlabel]");
  if (u && current) {
    const arr = (PREFS.labels || {})[current.appid] || [];
    PREFS.labels[current.appid] = arr.filter(x => x !== u.dataset.unlabel);
    if (!PREFS.labels[current.appid].length) delete PREFS.labels[current.appid];
    current.labels = PREFS.labels[current.appid] || [];
    savePrefs(); apply({keepGrid: true}); renderResult();
  }
  const gd = e.target.closest("[data-gotd]");
  if (gd) {
    const x = gameOfTheDay(); if (!x) return;
    if (gd.dataset.gotd === "show") { show(x.g); $("#main").scrollTo({top: 0, behavior: "smooth"}); sfx("pop"); }
    else { PREFS.gotdHidden = x.key; savePrefs(); renderBanners(); }
  }
});
let noteT;
document.addEventListener("input", e => {
  const t = e.target.closest("[data-note]"); if (!t) return;
  PREFS.notes = PREFS.notes || {};
  const v = t.value.slice(0, 2000);
  if (v.trim()) PREFS.notes[t.dataset.note] = v; else delete PREFS.notes[t.dataset.note];
  t.rows = Math.min(6, Math.max(1, v.split("\n").length + (v.length > 90 ? 1 : 0)));
  clearTimeout(noteT); noteT = setTimeout(savePrefs, 500);
});

/* ---------------------------------------------------------- mystery box */
let mysteryBusy = false;
async function mysteryBox() {
  if (spinning || mysteryBusy) return;
  if (!guard("beforePick", "mystery")) return;
  const counts = new Map();
  for (const g of POOL) for (const t of new Set([...g.tags.slice(0, 10), ...g.genres, ...(g.labels || [])]))
    if (!GENERIC_TAGS.has(t)) counts.set(t, (counts.get(t) || 0) + 1);
  const opts = [...counts].filter(([, c]) => c >= 3);
  if (!opts.length) return toast("Not enough tags for a mystery box yet :c");
  let r = Math.random() * opts.reduce((s, [, c]) => s + Math.sqrt(c), 0), theme = opts[0][0];
  for (const [t, c] of opts) { r -= Math.sqrt(c); if (r <= 0) { theme = t; break; } }
  mysteryBusy = true;
  const box = $("#result");
  try {
    if (!reducedMotion()) {
      box.innerHTML = `<div class="mystery"><div class="gift">🎁</div><div class="mtxt">What's inside…?</div></div>`;
      for (let i = 0; i < 6; i++) { sfx("tick"); await sleep(170); }
      box.innerHTML = `<div class="mystery"><div class="gift open">✨</div><div class="mtxt">Tonight's theme: <b>${esc(theme)}</b>!</div></div>`;
      sfx("pop"); celebrate(box.querySelector(".gift"), false);
      await sleep(1100);
    }
  } finally { mysteryBusy = false; }
  C().mystery++;
  await pick({filter: g => g.tags.includes(theme) || g.genres.includes(theme) || (g.labels || []).includes(theme), mystery: theme});
}
let lastMystery = {appid: null, theme: null};
on("chosen", (g, p, opts) => { lastMystery = {appid: g.appid, theme: opts && opts.mystery}; });
on("resultHeadline", g => lastMystery.appid === g.appid && lastMystery.theme ? `<div class="mpill">🎁 Mystery theme: <b>${esc(lastMystery.theme)}</b></div>` : "");

/* ---------------------------------------------------------- showdown */
let SD = null;
function showdown() {
  if (spinning) return;
  if (!guard("beforePick", "showdown")) return;
  if (POOL.length < 2) return toast("Need at least 2 games in the hat for a showdown!");
  const n = POOL.length >= 8 ? 8 : POOL.length >= 4 ? 4 : 2;
  const entrants = sample(n, null, 0.5);
  SD = {round: entrants, next: [], i: 0, champ: null};
  $("#showdown").showModal(); renderSD(); sfx("mode");
}
const roundName = n => n === 2 ? "Grand final" : n === 4 ? "Semi-finals" : n === 8 ? "Quarter-finals" : `Round of ${n}`;
function sdCard(g, k) {
  return `<button class="sd-card" data-sd-win="${k}">${thumb(g)}<b>${esc(g.name)}</b>
    <span class="muted">${fmtHours(g.playtime)}${g.review_pct != null ? " · " + g.review_pct + "% positive" : ""}${g.installed ? " · installed" : ""}</span>
    ${g.tags.length ? `<span class="dim">${g.tags.slice(0, 4).map(esc).join(" · ")}</span>` : ""}</button>`;
}
function renderSD() {
  const body = $("#sdBody");
  if (SD.champ) {
    const g = SD.champ;
    $("#sdTitle").textContent = "🏆 We have a champion!";
    body.innerHTML = `<div class="sd-champ">${thumb(g, "rimg")}<h2>${esc(g.name)}</h2>
      <div class="muted">Won ${Math.log2(SD.size)} match${SD.size > 2 ? "es" : ""} and earned a ♥ upvote</div>
      <div class="actions" style="justify-content:center">
        ${g.installed ? `<button class="btn good" data-sd-act="run"><svg><use href="#i-play"/></svg>Play it!</button>` : `<button class="btn good" data-sd-act="install"><svg><use href="#i-down"/></svg>Install</button>`}
        <button class="btn primary" data-sd-act="show">Show in picker</button>
        <button class="btn" data-sd-act="again">⚔️ New showdown</button></div></div>`;
    swapCats();
    return;
  }
  const a = SD.round[SD.i * 2], b = SD.round[SD.i * 2 + 1];
  $("#sdTitle").textContent = `⚔️ ${roundName(SD.round.length)} · match ${SD.i + 1} of ${SD.round.length / 2}`;
  body.innerHTML = `<div class="sd-vs">${sdCard(a, 0)}<div class="vs">VS</div>${sdCard(b, 1)}</div>
    <div class="hint" style="text-align:center">Which would you rather play right now? Click one, or use ← / →</div>`;
}
function sdWin(k) {
  if (!SD || SD.champ) return;
  SD.size = SD.size || SD.round.length;
  SD.next.push(SD.round[SD.i * 2 + k]); emit("duel", SD.round[SD.i * 2 + k], SD.round[SD.i * 2 + 1 - k]); SD.i++;
  sfx("pop");
  if (SD.i * 2 >= SD.round.length) {
    if (SD.next.length === 1) {
      const g = SD.champ = SD.next[0];
      setVote("g", g.appid, getVote("g", g.appid) + 1, true);
      C().showdowns++; addHistory(g.appid); markSeen([g.appid]);
      sfx("win"); setTimeout(() => celebrate($(".sd-champ h2"), true), 50);
      checkTrophies();
    } else { SD.round = SD.next; SD.next = []; SD.i = 0; sfx("mode"); }
  }
  renderSD();
}

/* ---------------------------------------------------------- stats tab */
function bars(title, rows, fmt, note) {
  if (!rows.length) return "";
  const max = Math.max(...rows.map(r => r[1]), 1);
  return `<div class="chartcard"><h3>${title}</h3>${note ? `<div class="hint" style="margin:-6px 0 8px">${note}</div>` : ""}
    ${rows.map(([k, v]) => `<div class="brow" title="${esc(k)}: ${esc(fmt(v))}"><span class="bl">${esc(k)}</span><div class="bt"><i style="width:${(v / max * 100).toFixed(1)}%"></i></div><span class="bv">${esc(fmt(v))}</span></div>`).join("")}</div>`;
}
function sumBy(list, keyFn, valFn) {
  const m = new Map();
  for (const g of list) for (const k of keyFn(g)) m.set(k, (m.get(k) || 0) + valFn(g));
  return [...m].sort((a, b) => b[1] - a[1]);
}
TABS.stats = el => {
  const c = C(); c.statsViewed++; savePrefs();
  const games = LIB.filter(g => g.type === "game" || g.type === "unknown");
  const mins = games.reduce((s, g) => s + g.playtime, 0);
  const never = games.filter(g => !g.playtime).length;
  const inst = LIB.filter(g => g.installed);
  const size = inst.reduce((s, g) => s + g.size, 0);
  const played = PREFS.played || [];
  const accepted = played.filter(p => p.picked).length;
  const days = Math.round(mins / 60 / 24);
  const tile = (big, small, sub = "") => `<div class="tile"><b>${big}</b><span>${small}</span>${sub ? `<em>${sub}</em>` : ""}</div>`;
  const hrs = m => fmtHours(m);
  const got = PREFS.trophies || {};
  el.innerHTML = `
    <div class="tiles">
      ${tile(games.length.toLocaleString(), "games", `${inst.length} installed`)}
      ${tile(Math.round(mins / 60).toLocaleString() + " h", "played in total", days >= 1 ? `that's ${days} whole day${days === 1 ? "" : "s"}!` : "")}
      ${tile(never.toLocaleString(), "never played", games.length ? `${Math.round(never / games.length * 100)}% of your library` : "")}
      ${tile(fmtSize(size) || "0 GB", "installed size")}
      ${tile(c.picks.toLocaleString(), "picks made", `${c.rerolls} rerolls`)}
      ${tile(c.picks ? Math.min(100, Math.round(accepted / c.picks * 100)) + "%" : "–", "picks you played", `${played.length} game${played.length === 1 ? "" : "s"} logged`)}
    </div>
    <div class="charts">
      ${bars("🎮 Most played", [...games].sort((a, b) => b.playtime - a.playtime).filter(g => g.playtime).slice(0, 10).map(g => [g.name, g.playtime]), hrs)}
      ${bars("🎭 Hours by genre", sumBy(games, g => g.genres, g => g.playtime).filter(r => r[1]).slice(0, 10), hrs)}
      ${bars("🏷️ Your tags, by hours played", sumBy(games, g => g.tags.slice(0, 5).filter(t => !GENERIC_TAGS.has(t)), g => g.playtime).filter(r => r[1]).slice(0, 10), hrs, "Counts each game's top 5 tags")}
      ${bars("📚 Backlog by genre", sumBy(games.filter(g => !g.playtime), g => g.genres, () => 1).slice(0, 10), v => v + " game" + (v === 1 ? "" : "s"), "Games you own but have never played")}
    </div>
    <div class="tsec" style="margin-top:22px"><h3>🏆 Trophies <span class="dim" style="font-size:13px">${Object.keys(got).length} of ${TROPHIES.length}</span></h3>
      <div class="trophies">${TROPHIES.map(t => `<div class="trophy ${got[t.id] ? "on" : ""}" title="${got[t.id] ? "Unlocked " + ago(got[t.id]) : "Locked"}">
        <span class="ti">${got[t.id] ? t.ic : "🔒"}</span><div><b>${esc(t.name)}</b><span>${esc(t.desc)}</span></div></div>`).join("")}</div></div>`;
  checkTrophies();
};

/* ---------------------------------------------------------- backup */
async function exportBackup() {
  try {
    const r = await api("/api/export", {data: {app: "steam-game-picker", version: 3, exported: new Date().toISOString(), prefs: PREFS}});
    toast(`Backup saved :3 ${r.path}`); sfx("up");
  } catch (e) { toast("Export failed: " + e.message); }
}
function importBackup(file) {
  const fr = new FileReader();
  fr.onload = async () => {
    try {
      const d = JSON.parse(fr.result);
      if (!d || d.app !== "steam-game-picker" || typeof d.prefs !== "object") throw new Error("that isn't a Game Picker backup");
      await api("/api/prefs", d.prefs);
      toast("Backup restored! reloading… :3");
      setTimeout(() => location.reload(), 700);
    } catch (e) { toast("Import failed: " + e.message); sfx("nope"); }
  };
  fr.readAsText(file);
}

/* ---------------------------------------------------------- wiring */
on("key", e => {
  const k = e.key.toLowerCase();
  if (k === "m") mysteryBox();
  else if (k === "s") showdown();
  else if (k === "p" && current && view === "game") $('[data-act="played"]')?.click();
  else if (e.key === "?") $("#helpDlg").showModal();
});
on("init", () => {
  C(); commitPrefs();
  C().flavors[document.documentElement.dataset.flavor] = 1;
  C().modes[fxMode()] = 1;
  renderTrophyCount();
  $("#mysteryBtn").onclick = mysteryBox;
  $("#showdownBtn").onclick = showdown;
  $("#sdBody").addEventListener("click", e => {
    const w = e.target.closest("[data-sd-win]"); if (w) return sdWin(+w.dataset.sdWin);
    const a = e.target.closest("[data-sd-act]"); if (!a || !SD) return;
    const g = SD.champ;
    if (a.dataset.sdAct === "again") return showdown();
    $("#showdown").close();
    if (a.dataset.sdAct === "show") { show(g, null, true); $("#main").scrollTo({top: 0, behavior: "smooth"}); }
    else { emit("played", g, a.dataset.sdAct); steam(a.dataset.sdAct, g); }
  });
  $("#showdown").addEventListener("keydown", e => {
    if (e.key === "ArrowLeft") { e.preventDefault(); sdWin(0); }
    if (e.key === "ArrowRight") { e.preventDefault(); sdWin(1); }
  });
  $("[data-sd-close]").onclick = () => $("#showdown").close();
  $("[data-help-close]").onclick = () => $("#helpDlg").close();
  const cp = commitPrefs();
  $("#sCommit").checked = cp.on; $("#sCommitMin").value = cp.minutes;
  $("#sCommit").onchange = e => { commitPrefs().on = e.target.checked; if (!e.target.checked) PREFS.commit.until = 0; savePrefs(); renderResult(); };
  $("#sCommitMin").oninput = e => { commitPrefs().minutes = clamp(+e.target.value || 20, 1, 240); savePrefs(); };
  $("#exportBtn").onclick = exportBackup;
  $("#importBtn").onclick = () => $("#importFile").click();
  $("#importFile").onchange = e => { if (e.target.files[0]) importBackup(e.target.files[0]); e.target.value = ""; };
  renderBanners();
  setInterval(() => { if (lockLeft() && view === "game") { const p = $(".lockpill"); if (p) p.outerHTML = lockPill() || ""; } }, 30000);
  checkTrophies();
});
