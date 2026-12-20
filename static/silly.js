"use strict";
/* =====================================================================
   silly.js: the silly stuff. Looks and sounds only: nothing in here
   changes the odds.
   · 🐱 a cat companion with a name: comments on picks and rerolls, naps
     when you're away, purrs when you pet it (and has limits)
   · 🎩 a wardrobe of hats, unlocked by trophies, seasons and secrets
   · 🥠 fortune cookies, 🔮 ask the cat, 🔴 a button you must not press
   · 🦆 duck parades in silly & chaos mode, 🪩 a secret disco
   · 🕹️ retro mode, mode-flavored button labels, "let the cat decide"
   · stats: your cat-sona, fun facts and the matchup leaderboard
   ===================================================================== */

const pickOne = a => a[Math.floor(Math.random() * a.length)];
function catPrefs() { return (PREFS.cat = Object.assign({name: "Biscuit", hat: "auto", chatty: true}, PREFS.cat || {})); }
const catName = () => (catPrefs().name || "Biscuit").trim() || "Biscuit";
const loud = s => s.toUpperCase();
function snd(fn) { if (fxPrefs().sound) fn(); }

/* ================================================================ sounds */
function purr() {
  const c = audio(); if (!c) return;
  const t = c.currentTime, vol = 0.26 * fxPrefs().volume / 100; if (vol <= 0) return;
  const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
  o.type = "sawtooth"; o.frequency.value = 44;
  f.type = "lowpass"; f.frequency.value = 360;
  lfo.frequency.value = 23; lg.gain.value = vol * 0.5;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 0.5, t + 0.1);
  g.gain.setValueAtTime(vol * 0.5, t + 0.75); g.gain.linearRampToValueAtTime(0.0001, t + 1.05);
  lfo.connect(lg).connect(g.gain); o.connect(f).connect(g).connect(c.destination);
  o.start(t); lfo.start(t); o.stop(t + 1.1); lfo.stop(t + 1.1);
}
const meow = () => { tone({f: 620, to: 980, d: 0.18, type: "triangle", v: 0.13, vib: 9}); tone({f: 980, to: 520, d: 0.34, type: "triangle", v: 0.13, at: 0.17, vib: 7}); };
const quack = () => { tone({f: 950, to: 480, d: 0.11, type: "sawtooth", v: 0.1}); tone({f: 1200, to: 600, d: 0.1, type: "square", v: 0.04}); };
const hiss = () => noise({d: 0.55, v: 0.16, hp: 3200});

/* ================================================================ 🐱 THE CAT */
const CAT_SYMS = ["#cat", "#cat-silly", "#cat-pixel", "#cat-sleep"];
let napping = false, lastActive = Date.now();
// a pixel-art cat for retro mode, and a sleepy one for naps
(() => {
  const art = [
    "..oo........oo..",
    ".opfo......ofpo.",
    ".opfffoooofffpo.",
    "offffffffffffffo",
    "offffffffffffffo",
    "offeeffffffeeffo",
    "offewffffffewffo",
    "offffffffffffffo",
    "ofppffeffeffppfo",
    "offffffeeffffffo",
    ".offffffffffffo.",
    "..oooffffffooo..",
    ".....oooooo.....",
  ];
  const fill = {o: "var(--cat-line)", f: "var(--cat-face)", p: "var(--cat-blush)", e: "var(--cat-line)", w: "var(--cat-face)"};
  let rects = "";
  art.forEach((row, y) => [...row].forEach((ch, x) => { if (fill[ch]) rects += `<rect x="${x}" y="${y}" width="1.04" height="1.04" style="fill:${fill[ch]}"/>`; }));
  const sprite = $("symbol#cat").parentNode;
  sprite.insertAdjacentHTML("beforeend", `<symbol id="cat-pixel" viewBox="-1 -2 18 18" shape-rendering="crispEdges">${rects}</symbol>`);
  const sleepy = $("symbol#cat").cloneNode(true);   // same cat, eyes closed
  sleepy.id = "cat-sleep";
  sleepy.querySelectorAll("circle").forEach(c => c.remove());
  sleepy.insertAdjacentHTML("beforeend", `<path d="M17.5 34.5 Q22 38.5 26.5 34.5 M37.5 34.5 Q42 38.5 46.5 34.5" fill="none" style="stroke:var(--cat-line)" stroke-width="2.6" stroke-linecap="round"/>`);
  sprite.appendChild(sleepy);
})();
swapCats = function () {
  const m = fxMode(), want = m === "silly" ? "#cat-silly" : m === "retro" ? "#cat-pixel" : "#cat";
  for (const u of $$("use")) {
    const h = u.getAttribute("href"); if (!CAT_SYMS.includes(h)) continue;
    const w = napping && u.closest(".catwrap") ? "#cat-sleep" : want;
    if (h !== w) u.setAttribute("href", w);
  }
};

const CAT_LINES = {
  hello: {
    cute:  ["hi hi! ready to pick something? :3", "welcome back!! i kept the hat warm", "*stretches* ok, let's find a game", "i'm {name}! let's play something :3"],
    chaos: ["THE HAT HUNGERS", "WE RIDE AT DAWN. OR NOW. NOW IS GOOD", "I HAVE HAD SEVEN COFFEES", "{NAME} IS AWAKE AND READY"],
    silly: ["blep", "i have returned from the void (the couch)", "hello i am a cat and i know about games", "mrrp? mrrp."],
    chill: ["hey. no rush.", "take your time :)", "welcome back", "nice to see you"],
    retro: ["PLAYER 1 READY", "PRESS SPACE TO START", "LOADING... 100%", "{NAME} ONLINE"],
  },
  pick: {
    cute:  ["ooh, {game}! good one :3", "{game}!! i have a good feeling", "the hat says {game} ✨", "{game} it is! have fun!"],
    chaos: ["{GAME}!!! NO TAKE-BACKS (THERE ARE TAKE-BACKS)", "THE PROPHECY SPOKE OF {GAME}", "{GAME} OR BUST", "BEHOLD: {GAME}"],
    silly: ["i rolled my face on the keyboard and got {game}", "{game}? {game}.", "the snacks have chosen {game}", "a little bird told me {game}. i ate the bird. jk"],
    chill: ["{game} sounds nice.", "maybe {game}?", "{game}. cozy.", "how about {game}."],
    retro: ["{GAME} SELECTED", "STAGE 1: {GAME}", "NOW LOADING {GAME}", "{GAME} UNLOCKED"],
  },
  pet: {
    cute:  ["purrrr 💗", "hehe that tickles", "more pls :3", "*happy loaf noises*"],
    chaos: ["PURR AT MAXIMUM POWER", "I AM VIBRATING", "YES. YES. YES."],
    silly: ["prrrrt?", "i am a happy potato", "*kneads the air*", "blep :P"],
    chill: ["purr.", "mm, nice.", "thank you."],
    retro: ["+1 HAPPINESS", "PURR.EXE RUNNING", "HP RESTORED"],
  },
};
const REROLL_LINES = [
  [1,  ["nope? ok, another one", "fair, not that one", "next!"]],
  [3,  ["picky today, huh :3", "hmm, the hat is thinking", "ok ok, one more"]],
  [5,  ["the hat is getting dizzy 😵‍💫", "{n} rerolls! are we shopping or playing?", "i think you just like the spin"]],
  [8,  ["i'm picking with my eyes closed now", "{n}. i'm counting. cats can count.", "psst: 🥊 This or That (V) can help"]],
  [12, ["you just like the sound effects, don't you", "the hat needs a nap after this", "{n} rerolls. i'm impressed, honestly"]],
  [20, ["...", "i'm going to lie down on the keyboard now", "{n}. i have seen things."]],
];
function fill(s, g) { return s.replace(/\{name\}/g, catName()).replace(/\{NAME\}/g, loud(catName())).replace(/\{game\}/g, g ? g.name : "").replace(/\{GAME\}/g, g ? loud(g.name) : ""); }
function line(kind, g) { const set = CAT_LINES[kind]; return fill(pickOne(set[fxMode()] || set.cute), g); }
let bubbleT = 0;
function say(text, ms = 3800, force) {
  if (!catPrefs().chatty && !force) return;
  const b = $("#catBubble"); if (!b) return;
  b.textContent = text; b.classList.remove("show"); void b.offsetWidth; b.classList.add("show");
  clearTimeout(bubbleT); bubbleT = setTimeout(() => b.classList.remove("show"), ms);
}

/* ---------------------------------------------------------- 🎩 wardrobe */
const trophyCount = () => Object.keys(PREFS.trophies || {}).length;
const SANTA = `<svg viewBox="0 0 40 30"><path d="M4 25 Q9 6 25 4 Q34 3 36 15 L31.5 16 Q30 10 25 10.5 Q16 12 13.5 25Z" style="fill:var(--ctp-red)"/><rect x="2" y="21.5" width="27" height="7.5" rx="3.75" fill="#fff" style="stroke:var(--ctp-surface2)"/><circle cx="34" cy="17" r="4.4" fill="#fff" style="stroke:var(--ctp-surface2)"/></svg>`;
const HATS = [
  {id: "none",    ic: "",   name: "No hat",     need: "",                                   ok: () => true},
  {id: "auto",    ic: "🗓️", name: "Seasonal",   need: "Santa in December, pumpkin in October", ok: () => true},
  {id: "bow",     ic: "🎀", name: "Bow",        need: "Free!",                              ok: () => true},
  {id: "flower",  ic: "🌸", name: "Flower",     need: "Earn 3 trophies",                    ok: () => trophyCount() >= 3},
  {id: "cap",     ic: "🧢", name: "Cap",        need: "Earn 8 trophies",                    ok: () => trophyCount() >= 8},
  {id: "tophat",  ic: "🎩", name: "Top hat",    need: "Earn 15 trophies",                   ok: () => trophyCount() >= 15},
  {id: "crown",   ic: "👑", name: "Crown",      need: "Earn 25 trophies",                   ok: () => trophyCount() >= 25},
  {id: "grad",    ic: "🎓", name: "Grad cap",   need: "Earn 40 trophies",                   ok: () => trophyCount() >= 40},
  {id: "santa",   ic: "", svg: SANTA, name: "Santa hat", need: "Only in December",          ok: () => new Date().getMonth() === 11},
  {id: "pumpkin", ic: "🎃", name: "Pumpkin",    need: "Only in October",                    ok: () => new Date().getMonth() === 9},
  {id: "duck",    ic: "🦆", name: "Duck",       need: "Catch 5 ducks (silly or chaos mode)", ok: () => (C().ducks || 0) >= 5},
  {id: "disco",   ic: "🪩", name: "Disco ball", need: "Find the secret disco",              ok: () => (C().disco || 0) >= 1},
  {id: "siren",   ic: "🚨", name: "Siren",      need: "Press the button you shouldn't. A lot.", ok: () => (C().dnp || 0) >= 10},
];
function currentHat() {
  let id = catPrefs().hat;
  if (id === "auto") { const m = new Date().getMonth(); id = m === 11 ? "santa" : m === 9 ? "pumpkin" : "none"; }
  const h = HATS.find(x => x.id === id);
  return h && h.ok() ? h : HATS[0];
}
function renderCat() {
  const w = $(".catwrap"); if (!w) return;
  const h = currentHat(), el = $("#catHat");
  el.innerHTML = h.svg || h.ic || ""; el.dataset.hat = h.id;
  w.classList.toggle("nap", napping);
  swapCats();
}
function wearHat(id) {
  const h = HATS.find(x => x.id === id); if (!h) return;
  if (!h.ok()) { toast(`🔒 ${h.name}: ${h.need}`); snd(() => sfx("nope")); return; }
  catPrefs().hat = id;
  const c = C(); c.hats = c.hats || {}; c.hats[currentHat().id] = 1;
  savePrefs(); renderCat(); renderCatSettings(); checkTrophies();
  if (id !== "none") { say(pickOne(["do i look cute? :3", "fancy!", "i feel powerful", "✨ fashion ✨"]), 2500); snd(meow); }
}
function renderCatSettings() {
  const p = catPrefs(), cur = p.hat;
  if (document.activeElement !== $("#sCatName")) $("#sCatName").value = p.name;
  $("#sChatty").checked = p.chatty;
  $("#sHats").innerHTML = HATS.map(h => `<button class="hatbtn ${cur === h.id ? "on" : ""} ${h.ok() ? "" : "locked"}" data-hat="${h.id}" title="${esc(h.ok() ? h.name : "Locked: " + h.need)}">
    <span class="hi">${h.ok() ? (h.svg || h.ic || "🚫") : "🔒"}</span><span>${esc(h.name)}</span></button>`).join("");
}

/* ---------------------------------------------------------- petting + naps */
let petTimes = [], grumpyUntil = 0;
function pet() {
  const now = Date.now(), w = $(".catwrap");
  if (napping) wake();
  if (now < grumpyUntil) { say("😾 no. i'm busy being grumpy", 1800, true); snd(() => sfx("nope")); return; }
  petTimes = petTimes.filter(t => now - t < 3000); petTimes.push(now);
  if (petTimes.length >= 9) {
    grumpyUntil = now + 5000; petTimes = [];
    say("ok ok ENOUGH pets 😾", 2600, true); snd(hiss);
    w.classList.remove("grump"); void w.offsetWidth; w.classList.add("grump");
    return;
  }
  const n = cnt("pets", 1);
  snd(purr);
  if (!reducedMotion()) burst(w, ["💗", "💕", "✨", "💖"], 5);
  w.classList.remove("petted"); void w.offsetWidth; w.classList.add("petted");
  if (n === 1 || n % 25 === 0 || Math.random() < 0.35) say(n % 25 === 0 ? `${n} pets! you're a certified cat person 💗` : line("pet"), 2200, true);
  savePrefs(); checkTrophies();
}
function wake() {
  lastActive = Date.now();
  if (!napping) return;
  napping = false; renderCat(); cnt("wakes", 1); checkTrophies();
  say(pickOne(["huh? oh! hi :3", "*yawn* i wasn't sleeping", "five more minutes...", "mrrp? you're back!"]), 2600);
}

/* ---------------------------------------------------------- what the cat says, when */
on("picked", g => { if (Math.random() < 0.85) say(line("pick", g)); });
on("reroll", () => {
  const n = C().rerollStreak;
  let set = null;
  for (const [min, lines] of REROLL_LINES) if (n >= min) set = lines;
  if (n === 1 ? Math.random() < 0.4 : [3, 5, 8, 12, 20].includes(n) || (n > 20 && n % 5 === 0)) {
    const s = pickOne(set).replace(/\{n\}/g, n);
    say(["chaos", "retro"].includes(fxMode()) ? loud(s) : s);
  }
});
on("logged", (g, e) => { if (!e.backfill && e.how !== "steam") setTimeout(() => say(pickOne([`yay, have fun with ${g.name}! :3`, `go go go! ${g.name} time`, "good luck, have fun! 🎮"])), 600); });
on("sessionEnd", (g, m) => { if (g) say(`welcome back! ${fmtMin(m)} of ${g.name}, nice :3`, 4200); });
on("vote", (kind, key, lv) => {
  if (Math.random() > 0.5) return;
  if (lv === 3) say(pickOne(["LOVE?! noted 💖", "aww, a favorite!", "the hat will remember ♡"]), 2200);
  else if (lv === -3) say(pickOne(["rarely, got it. into the box it goes 📦", "banished to the bottom of the hat", "it shall be hidden… mostly"]), 2400);
});
on("fxMode", () => setTimeout(() => say(line("hello"), 2600), 200));
on("duel", (w, l, src) => { if (src === "tot" && Math.random() < 0.15) say(pickOne([`${w.name}, interesting...`, "the plot thickens", "noted, noted"]), 1800); });

/* ================================================================ 🥠 FORTUNE COOKIES */
const FORTUNES = [
  "The best game is the one you actually start.",
  "A short game will feel like a long vacation.",
  "Your save file believes in you.",
  "Someone, somewhere, is also stuck on the menu screen.",
  "Beware of “just one more turn”.",
  "A cozy evening is in your near future.",
  "You will find a hidden gem in plain sight.",
  "The loading screen is part of the journey.",
  "Your controller misses you.",
  "An old favorite will feel new again.",
  "The cat approves of your choices. Mostly.",
  "A friend will invite you to play something. Say yes.",
  "You already own your next favorite game.",
  "Hydrate. Then play.",
  "The odds are in your favor (the cat checked).",
  "Every reroll brings you closer to destiny. Or dinner.",
  "A tidy library is a happy library.",
  "Your next achievement is closer than you think.",
  "Good things come to those who pick.",
  "You will spend 20 minutes choosing and 3 hours playing. Worth it.",
  "Snacks first, then games. Trust the process.",
  "Today is a good day to finish something.",
  "Fortune favors the player who reads the tutorial.",
  "You will press “Nah, another” at least once more today.",
  "Not every game needs to be finished to be loved.",
  "The quiet game in your backlog has a loud surprise.",
  "Something you skipped twice deserves a third look.",
  "A game you haven't opened in over a year is thinking about you: {stale}.",
  "Your next adventure is already installed: {inst}.",
  "Make peace with your backlog. Start with {backlog}.",
  "Today's lucky tag: {tag}.",
];
function fortune() {
  const games = LIB.filter(g => (g.type === "game" || g.type === "unknown") && !hidSet.has(g.appid));
  const fills = {
    stale: games.filter(g => g.playtime && g.last_played && NOW() - g.last_played > 365 * DAY),
    inst: games.filter(g => g.installed && g.playtime < 120),
    backlog: games.filter(g => !g.playtime),
  };
  const tags = [...new Set(games.flatMap(g => specificTags(g).slice(0, 3)))];
  const ok = FORTUNES.filter(f => !/\{(stale|inst|backlog)\}/.test(f) || fills[f.match(/\{(\w+)\}/)[1]].length).filter(f => !f.includes("{tag}") || tags.length);
  let text = pickOne(ok), game = null;
  const m = text.match(/\{(stale|inst|backlog)\}/);
  if (m) { game = pickOne(fills[m[1]]); text = text.replace(m[0], game.name); }
  text = text.replace("{tag}", pickOne(tags) || "");
  const nums = new Set(); while (nums.size < 3) nums.add(1 + Math.floor(Math.random() * 99));
  return {text, game, nums: [...nums].sort((a, b) => a - b)};
}
function fortuneCookie() {
  const d = $("#cookieDlg"), f = fortune();
  $("#cookieBody").innerHTML = `<div class="cookie"><span class="ck">🥠</span><span class="ck crumb l">🥠</span><span class="ck crumb r">🥠</span></div>
    <div class="paper"><p>${esc(f.text)}</p><div class="lucky">Lucky numbers: ${f.nums.join(" · ")}</div></div>
    <div class="actions" style="justify-content:center">${f.game ? `<button class="btn primary" data-cookie-show="${f.game.appid}">Show me ${esc(f.game.name)}</button>` : ""}<button class="btn" data-cookie-again>🥠 Another</button></div>`;
  if (!d.open) d.showModal();
  $("#cookieBody [data-cookie-again]").focus();   // Enter = another cookie
  const ck = $("#cookieBody .cookie");
  setTimeout(() => { ck.classList.add("crack"); snd(() => { noise({d: 0.18, v: 0.22, hp: 1800}); noise({d: 0.12, v: 0.15, hp: 3500, at: 0.08}); }); }, 450);
  setTimeout(() => { $("#cookieBody .paper")?.classList.add("open"); snd(() => sfx("pop")); }, 800);
  cnt("fortunes", 1); savePrefs(); checkTrophies();
}

/* ================================================================ 🔮 ASK THE CAT */
const ANSWERS = {
  yes:   ["The paws say yes.", "Absolutely. With sprinkles.", "Purr-obably!", "Yes, and bring snacks.", "The whiskers are tingling: yes!", "Signs point to the couch. So, yes."],
  no:    ["The cat has spoken: no.", "Not today, friend.", "The yarn says no.", "Hiss. That's a no.", "Very unlikely. Very.", "No, but I respect the question."],
  maybe: ["Ask again after my nap.", "The crystal ball is foggy. Try again.", "Hmm... feed me and ask again.", "Maybe? I got distracted by a bug.", "Can't say. Too busy loafing."],
};
function findGames(q) {
  const s = " " + q.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ") + " ";
  const hits = [];
  for (const g of [...LIB].sort((a, b) => b.name.length - a.name.length)) {
    const n = " " + g.name.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim() + " ";
    if (n.trim().length >= 4 && s.includes(n) && !hits.some(h => h.name.toLowerCase().includes(g.name.toLowerCase()))) hits.push(g);
  }
  return hits.slice(0, 2);
}
function answer(q) {
  const games = findGames(q), N = POOL.length;
  const oddsOf = g => ODDS.get(g.appid);
  if (games.length === 2) {
    const [a, b] = games, pa = oddsOf(a) || 0, pb = oddsOf(b) || 0;
    if (!pa && !pb) return {text: "Neither of those is in the hat right now! Check your filters :3"};
    const w = pa >= pb ? a : b;
    return {text: `${w.name}! It has ${pct(Math.max(pa, pb))} odds vs ${pct(Math.min(pa, pb))}.`, game: w};
  }
  if (games.length === 1) {
    const g = games[0], p = oddsOf(g);
    if (!p) return {text: `${g.name} isn't even in the hat right now! ${hidSet.has(g.appid) ? "You hid it." : "Check your filters :3"}`, game: g};
    const rel = p * N;
    if (rel >= 1.5) return {text: `Yes! ${g.name} has ${pct(p)} odds right now, ${mult(rel)} the average.`, game: g};
    if (rel >= 0.6) return {text: `Sure, why not? ${g.name} is a solid ${pct(p)} pick right now.`, game: g};
    return {text: `Hmm, the hat isn't feeling ${g.name} right now (${pct(p)}). Maybe another day?`, game: g};
  }
  if (/\b(what|which)\b.*\bplay\b/i.test(q) && POOL.length) { const [g] = sample(1); return {text: `How about ${g.name}?`, game: g}; }
  const r = Math.random(), kind = r < 0.45 ? "yes" : r < 0.8 ? "no" : "maybe";
  return {text: pickOne(ANSWERS[kind])};
}
function askCat() {
  const d = $("#askDlg");
  $("#askOut").innerHTML = `<div class="orb">🔮</div><div class="muted">Ask ${esc(catName())} anything (yes or no works best).<br>Mention a game and the cat checks its odds.</div>`;
  $("#askQ").value = "";
  if (!d.open) d.showModal();
  $("#askQ").focus();
}
function doAsk() {
  const q = $("#askQ").value.trim();
  if (!q) return $("#askQ").focus();
  const out = $("#askOut");
  out.innerHTML = `<div class="orb shaking">🔮</div><div class="muted">${esc(catName())} is staring into the orb…</div>`;
  snd(() => tone({f: 300, to: 900, d: 0.6, v: 0.08, vib: 6}));
  setTimeout(() => {
    const a = answer(q);
    out.innerHTML = `<div class="orb">🔮</div><div class="answer">“${esc(a.text)}”</div>
      ${a.game ? `<button class="btn small primary" data-ask-show="${a.game.appid}">Show me ${esc(a.game.name)}</button>` : ""}`;
    snd(() => sfx("pop"));
    cnt("oracle", 1); savePrefs(); checkTrophies();
  }, 1100);
}

/* ================================================================ 🔴 DO NOT PRESS */
const DNP = [
  "Hey! It literally says do not press.", "Please don't.", "I'm telling the cat.", "The button is getting nervous.",
  "Okay, now you've done it.", "…nothing happened. Or did it?", "Fine. Have some confetti.", "Stop it. Seriously.",
  "One more and there will be consequences.",
];
const DNP_MORE = ["The button is tired.", "You've pressed it {n} times.", "The button has filed a complaint.", "Please press responsibly.",
  "Error 418: still not a teapot.", "This is not a game. Well. It's a game picker.", "The cat is pretending not to see this.", "{n}. The button remembers."];
function doNotPress() {
  const n = cnt("dnp", 1); savePrefs();
  const b = $("#dnpBtn");
  b.classList.remove("pressed"); void b.offsetWidth; b.classList.add("pressed");
  snd(() => { tone({f: 180, d: 0.18, type: "square", v: 0.08}); tone({f: 140, d: 0.25, type: "square", v: 0.08, at: 0.18}); });
  if (n === 3) say("i saw that. 👀", 2200, true);
  if (n === 5 && fxMode() !== "chill") shake();
  if (n === 7) { if (!reducedMotion()) (fxMode() === "silly" ? emojiRain(26) : confetti(80)); }
  if (n === 10) {
    toast("🚨 You win. The cat now owns a siren hat. Happy? (Settings → Your cat)");
    catPrefs().hat = "siren"; renderCat(); snd(() => arp([660, 880, 660, 880, 660, 880], {type: "square", v: 0.06, d: 0.12, step: 0.13}));
    checkTrophies(); return;
  }
  toast(n <= DNP.length ? DNP[n - 1] : pickOne(DNP_MORE).replace(/\{n\}/g, n));
}

/* ================================================================ 🦆 DUCK PARADE (silly & chaos) */
let duckT = 0;
function scheduleDucks() { clearTimeout(duckT); duckT = setTimeout(() => { duckParade(); scheduleDucks(); }, (35 + Math.random() * 55) * 1000); }
function duckParade(force) {
  if (!force && (!["silly", "chaos"].includes(fxMode()) || document.visibilityState !== "visible" || reducedMotion() || document.querySelector("dialog[open]"))) return;
  const n = Math.random() < 0.35 ? 3 + Math.floor(Math.random() * 3) : 1, dur = 9 + Math.random() * 5, rtl = Math.random() < 0.5;
  for (let i = 0; i < n; i++) {
    const d = document.createElement("button");
    d.className = "duck" + (i ? " baby" : "") + (rtl ? " rtl" : "");
    d.textContent = "🦆"; d.title = "Catch the duck!";
    d.style.animationDuration = `${dur}s, .45s`; d.style.animationDelay = `${i * 0.55}s, 0s`;
    d.onclick = () => catchDuck(d);
    document.body.appendChild(d);
    setTimeout(() => d.remove(), (dur + i * 0.55 + 0.5) * 1000);
  }
  snd(quack);
}
function catchDuck(d) {
  if (d.dataset.caught) return; d.dataset.caught = "1";
  const r = d.getBoundingClientRect();
  particle("+1 🦆", r.left, r.top - 10, "spark", {"--dx": "0px", "--dy": "-60px", "--rot": "0deg"});
  d.classList.add("caught"); setTimeout(() => d.remove(), 400);
  snd(quack);
  const n = cnt("ducks", 1); savePrefs(); checkTrophies();
  if (n === 5) toast("🦆 5 ducks! Your cat can now wear a duck (Settings → Your cat)");
  else say(n === 1 ? "you caught a duck!! 🦆" : `${n} ducks caught. the pond is getting nervous`, 2500);
}

/* ================================================================ 🪩 SECRET DISCO
   ↑ ↑ ↓ ↓ ← → ← → B A. (B and A are shortcuts too, so they're held back
   while the code is being typed.)                                       */
const CODE = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
let codeAt = 0, discoOn = false;
document.addEventListener("keydown", e => {
  if (e.target.matches && e.target.matches("input, select, textarea")) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === CODE[codeAt]) {
    codeAt++;
    if (codeAt >= 8) { e.preventDefault(); e.stopImmediatePropagation(); }
    if (codeAt === CODE.length) { codeAt = 0; disco(); }
  } else codeAt = k === "ArrowUp" ? (codeAt === 2 ? 2 : 1) : 0;
});
function discoMusic() {
  const c = audio(); if (!c || !fxPrefs().sound) return () => {};
  const bus = c.createGain(); bus.gain.value = fxPrefs().volume / 100; bus.connect(c.destination);
  const t0 = c.currentTime + 0.05, beat = 0.5;
  const note = (f, at, d, type, v, to) => {
    const o = c.createOscillator(), g = c.createGain(), t = t0 + at;
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(bus); o.start(t); o.stop(t + d + 0.05);
  };
  const hat = at => {
    const n = Math.ceil(c.sampleRate * 0.05), buf = c.createBuffer(1, n, c.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = t0 + at;
    s.buffer = buf; f.type = "highpass"; f.frequency.value = 7000;
    g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    s.connect(f).connect(g).connect(bus); s.start(t);
  };
  const bass = [110, 220, 110, 220, 98, 196, 98, 196, 131, 262, 131, 262, 147, 294, 147, 294];
  const chords = [[440, 554, 659], [392, 494, 587], [523, 659, 784], [587, 740, 880]];
  for (let b = 0; b < 22; b++) {
    note(150, b * beat, 0.22, "sine", 0.5, 45);
    hat(b * beat + beat / 2);
    note(bass[(b * 2) % 16], b * beat, 0.2, "square", 0.05); note(bass[(b * 2 + 1) % 16], b * beat + beat / 2, 0.2, "square", 0.05);
    if (b % 2 === 1) for (const f of chords[Math.floor(b / 4) % 4]) note(f, b * beat, 0.16, "triangle", 0.04);
  }
  return () => { bus.gain.setTargetAtTime(0, c.currentTime, 0.08); setTimeout(() => bus.disconnect(), 600); };
}
function disco() {
  if (discoOn) return;
  discoOn = true;
  cnt("disco", 1); savePrefs(); checkTrophies();
  const el = document.createElement("div");
  el.className = "disco";
  el.innerHTML = `<div class="beams"></div><div class="dots"></div><div class="ball">🪩</div><div class="discotext">DISCO MODE</div>`;
  document.body.appendChild(el);
  say("💃 the cat is dancing 🕺", 5000, true);
  toast("🪩 Secret disco! Your cat can now wear a disco ball (Settings → Your cat)");
  const stop = discoMusic();
  const end = () => {
    if (!discoOn) return; discoOn = false;
    el.classList.add("out"); setTimeout(() => el.remove(), 700); stop();
    document.removeEventListener("keydown", onKey);
  };
  const onKey = e => { if (e.key === "Escape") end(); };
  document.addEventListener("keydown", onKey);
  setTimeout(end, 11500);
}

/* ================================================================ 🕹️ RETRO MODE */
FX_MODES.retro = {ic: "🕹️", name: "Retro", sub: "SELECT YOUR GAME"};   // silly.css adds a blinking cursor
SOUNDS.retro = {
  tick:   () => tone({f: 880, d: 0.03, type: "square", v: 0.05}),
  win:    () => arp([523, 659, 784, 1047, 784, 1047], {type: "square", v: 0.07, d: 0.12, step: 0.075}),
  up:     () => { tone({f: 523, d: 0.06, type: "square", v: 0.07}); tone({f: 1047, d: 0.08, type: "square", v: 0.07, at: 0.06}); },
  down:   () => { tone({f: 392, d: 0.06, type: "square", v: 0.07}); tone({f: 196, d: 0.1, type: "square", v: 0.07, at: 0.06}); },
  pop:    () => tone({f: 1319, d: 0.05, type: "square", v: 0.06}),
  trophy: () => arp([784, 988, 1175, 1568, 1976], {type: "square", v: 0.07, d: 0.1, step: 0.06}),
  mode:   () => tone({f: 220, to: 880, d: 0.18, type: "square", v: 0.07}),
  nope:   () => { tone({f: 147, d: 0.12, type: "square", v: 0.08}); tone({f: 131, d: 0.2, type: "square", v: 0.08, at: 0.12}); },
};
ANNOUNCE.retro = ["★ STAGE SELECT ★", "INSERT COIN... ACCEPTED", "HIGH SCORE PICK:", "PLAYER 1 HAS CHOSEN:", "LOADING CARTRIDGE...", "LEVEL UP! YOUR GAME:", "CONTINUE? YES:"];
const _celebrateSilly = celebrate;
celebrate = function (el, big) {
  if (fxMode() !== "retro") return _celebrateSilly(el, big);
  if (reducedMotion() || !el) return;
  const r = el.getBoundingClientRect(), cols = ACCENTS.map(a => `var(--ctp-${a})`), n = big ? 28 : 14;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, d = 50 + (i % 3) * 45;
    const s = particle("", r.left + r.width / 2, r.top + r.height / 2, "spark pxl",
      {"--dx": Math.round(Math.cos(a) * d / 8) * 8 + "px", "--dy": Math.round(Math.sin(a) * d / 8) * 8 + "px", "--rot": "0deg"});
    s.style.background = cols[i % cols.length];
  }
  if (big) particle("+1UP", r.left + r.width / 2 - 20, r.top - 4, "spark pxltxt", {"--dx": "0px", "--dy": "-64px", "--rot": "0deg"});
};

/* ---------------------------------------------------------- button labels per mode */
const MODE_LABELS = {
  silly: {pick: "Gimme a game!!", pick3: "Three-sies", reroll: "Nope, next!", mystery: "🎁 Mystery sock", showdown: "⚔️ Rumble", tot: "🥊 Eeny meeny"},
  chaos: {pick: "PICK!!!", pick3: "GIVE ME THREE", reroll: "REROLL REALITY", mystery: "🎁 ??????", showdown: "⚔️ FIGHT!!", tot: "🥊 VERSUS"},
  retro: {pick: "INSERT COIN", pick3: "3 PLAYER", reroll: "CONTINUE?", mystery: "🎁 LOOT BOX", showdown: "⚔️ VS MODE", tot: "🥊 1P VS 2P"},
};
function setBtnText(btn, text) {
  if (!btn) return;
  const tn = [...btn.childNodes].find(n => n.nodeType === 3 && n.textContent.trim()); if (!tn) return;
  if (btn.dataset.orig == null) btn.dataset.orig = tn.textContent;
  const o = btn.dataset.orig;
  tn.textContent = text != null ? text + (o.endsWith(" ") ? " " : "") : o;
}
function applyLabels() {
  const L = MODE_LABELS[fxMode()] || {};
  setBtnText($("#pickBtn"), L.pick); setBtnText($("#pick3Btn"), L.pick3);
  setBtnText($("#mysteryBtn"), L.mystery); setBtnText($("#showdownBtn"), L.showdown); setBtnText($("#totBtn"), L.tot);
  setBtnText($('#result [data-act="reroll"]'), L.reroll);
}

/* ================================================================ 🐾 LET THE CAT DECIDE (from 3 choices)
   Just for fun: it picks by the choices' odds, and since you didn't choose,
   nothing is learned from it.                                          */
const _renderResultSilly = renderResult;
renderResult = function () {
  _renderResultSilly();
  if (view === "shortlist" && shortlist.length > 1) $("#result .shortlist")?.insertAdjacentHTML("beforeend", `<div class="catdecide"><button class="btn small" id="catDecide">🐾 Let ${esc(catName())} decide</button></div>`);
  applyLabels();
};
async function catDecide() {
  if (spinning || view !== "shortlist") return;
  const cards = $$("#result .sl"); if (cards.length < 2) return;
  const tot = shortlist.reduce((s, x) => s + (x.p || 0), 0);
  let r = Math.random() * tot, idx = 0;
  for (; idx < shortlist.length - 1; idx++) { r -= shortlist[idx].p || 0; if (r <= 0) break; }
  spinning = true;
  say(pickOne(["hmm… let me see…", "eeny, meeny, miney…", "*taps each one with a paw*"]), 2000);
  try {
    const steps = 3 * cards.length + idx;
    for (let i = 0; i <= steps; i++) {
      cards.forEach((c, j) => c.classList.toggle("paw", j === i % cards.length));
      snd(() => sfx("tick"));
      await sleep(reducedMotion() ? 20 : 70 + i * i * 1.6);
    }
    await sleep(reducedMotion() ? 50 : 420);
  } finally { spinning = false; }
  const {g, p} = shortlist[idx];
  cnt("catDecides", 1); addHistory(g.appid);
  show(g, p, true);
  say(`i choose… ${g.name}! 🐾`, 3000);
  snd(() => sfx("win")); checkTrophies();
}

/* ================================================================ 📊 STATS: cat-sona, fun facts, leaderboard */
function catsona() {
  const games = LIB.filter(g => g.type === "game" || g.type === "unknown");
  const mins = games.reduce((s, g) => s + g.playtime, 0), never = games.filter(g => !g.playtime).length;
  const top = [...games].sort((a, b) => b.playtime - a.playtime)[0], c = C();
  const played = (PREFS.played || []).filter(e => !e.backfill);
  const night = played.filter(e => { const h = new Date(e.t * 1000).getHours(); return h >= 23 || h < 4; }).length;
  const topTags = sumBy(games, g => g.tags.slice(0, 5).filter(t => !GENERIC_TAGS.has(t)), g => g.playtime).filter(x => x[1]).slice(0, 4).map(x => x[0]);
  const any = list => topTags.some(t => list.includes(t));
  const cands = [
    [top && mins > 600 && top.playtime / mins > 0.3, "🍞", "The Loyal Loaf", `Found the one (${top && top.name}) and curled up in it. Why look anywhere else?`],
    [played.length >= 6 && night / played.length > 0.35, "🦉", "The Night Prowler", "Most active after dark. Eyes glowing, controller in paw."],
    [c.picks >= 10 && c.rerolls / Math.max(1, c.picks) > 2, "🌀", "The Indecisive Floof", "Loves the spin more than the game. The hat is dizzy."],
    [games.length >= 20 && never / games.length > 0.5, "🐉", "The Dragon Hoarder", "Sleeps on a glittering pile of games, mostly unplayed. Owning them is half the fun."],
    [any(["Cozy", "Relaxing", "Farming Sim", "Life Sim", "Cute", "Wholesome"]), "🧸", "The Cozy Loaf", "Blanket on, tea out, nothing scary allowed."],
    [any(["Souls-like", "Difficult", "Roguelike", "Roguelite", "Bullet Hell"]), "😼", "The Feral Gremlin", "Likes it hard and keeps coming back for more. Respect."],
    [any(["Strategy", "Turn-Based", "Grand Strategy", "Puzzle", "Tactical", "4X", "Deckbuilder"]), "🧠", "The Big-Brain Tabby", "Thinks three moves ahead, then naps on the map."],
    [any(["Open World", "Exploration", "Sandbox", "Survival"]), "🧭", "The Wandering Stray", "Never takes the main road. There's a cave over there."],
    [any(["Story Rich", "Narrative", "Visual Novel", "RPG"]), "📖", "The Story Sniffer", "Here for the characters, stays for the ending, cries a little."],
    [any(["Multiplayer", "Co-op", "Online Co-op", "PvP"]), "🐾", "The Party Cat", "Better with friends. Will absolutely knock your stuff off the table."],
  ];
  const hit = cands.find(x => x[0]) || [true, "🐱", "The Curious Cat", "A little bit of everything. Sniffs every box, sits in most of them."];
  return {ic: hit[1], name: hit[2], desc: hit[3]};
}
function funFacts() {
  const games = LIB.filter(g => g.type === "game" || g.type === "unknown"), facts = [], c = C();
  const mins = games.reduce((s, g) => s + g.playtime, 0);
  if (mins > 120) facts.push(["🍿", `You've played ${Math.round(mins / 60).toLocaleString()} hours in total. That's about ${Math.round(mins / 120).toLocaleString()} movies back to back.`]);
  const top = [...games].sort((a, b) => b.playtime - a.playtime)[0];
  if (top && mins && top.playtime > 60) facts.push(["🥇", `${top.name} is ${Math.round(top.playtime / mins * 100)}% of all your playtime.`]);
  const todo = games.filter(g => g.median_playtime && g.playtime < g.median_playtime);
  if (todo.length > 3) {
    const left = todo.reduce((s, g) => s + g.median_playtime - g.playtime, 0) / 60;
    const days = left / 2, span = days < 60 ? `${Math.round(days)} days` : days < 730 ? `${Math.round(days / 30.4)} months` : `${Math.round(days / 365 * 10) / 10} years`;
    facts.push(["📚", `Finishing your ${todo.length.toLocaleString()} unfinished games would take ~${Math.round(left).toLocaleString()} hours. At 2 hours a day, that's ${span}.`]);
  }
  const dated = games.filter(g => g.release_year).sort((a, b) => a.release_year - b.release_year);
  if (dated.length > 1) facts.push(["🦖", `Oldest: ${dated[0].name} (${dated[0].release_year}). Newest: ${dated[dated.length - 1].name} (${dated[dated.length - 1].release_year}).`]);
  const blink = games.filter(g => g.playtime > 0 && g.playtime < 10).length;
  if (blink) facts.push(["👀", `${blink} game${blink === 1 ? "" : "s"} played for under 10 minutes. Did ${blink === 1 ? "it" : "they"} even finish loading?`]);
  if (c.picks) facts.push(["🎩", `The hat has been spun ${c.picks.toLocaleString()} time${c.picks === 1 ? "" : "s"}, with ${c.rerolls.toLocaleString()} reroll${c.rerolls === 1 ? "" : "s"}. Longest reroll streak: ${c.maxRerollStreak}.`]);
  const bits = [c.pets && `${c.pets} pet${c.pets === 1 ? "" : "s"} given`, c.ducks && `${c.ducks} duck${c.ducks === 1 ? "" : "s"} caught`, c.fortunes && `${c.fortunes} fortune${c.fortunes === 1 ? "" : "s"} read`, c.dnp && `the forbidden button pressed ${c.dnp}×`].filter(Boolean);
  if (bits.length) facts.push(["🐱", `${catName()} report: ${bits.join(", ")}.`]);
  return facts.slice(0, 7);
}
function eloBoard() {
  return Object.entries(PREFS.elo || {}).map(([id, e]) => ({g: BYID.get(+id), e})).filter(x => x.g && x.e.w + x.e.l >= 2)
    .sort((a, b) => eloEff(b.e) - eloEff(a.e)).slice(0, 10);
}
const _statsTabSilly = TABS.stats;
TABS.stats = el => {
  _statsTabSilly(el);
  const s = catsona(), facts = funFacts(), board = eloBoard();
  const html = `<div class="funrow">
    <div class="chartcard sona"><h3>🐱 Your cat-sona</h3><div class="sona-ic">${s.ic}</div><b>${esc(s.name)}</b><p>${esc(s.desc)}</p>
      <button class="btn small" id="copySona">📋 Copy my cat-sona</button></div>
    ${facts.length ? `<div class="chartcard facts"><h3>✨ Fun facts</h3>${facts.map(([ic, t]) => `<div class="fact"><span>${ic}</span><span>${esc(t)}</span></div>`).join("")}</div>` : ""}
    <div class="chartcard board"><h3>🥊 Matchup leaderboard</h3>${board.length
      ? board.map((x, i) => `<div class="lb" data-id="${x.g.appid}"><span class="rk">${["🥇", "🥈", "🥉"][i] || i + 1}</span><span class="nm">${esc(x.g.name)}</span><span class="r">${Math.round(x.e.r)}</span><span class="dim">${x.e.w}–${x.e.l}</span></div>`).join("")
      : `<div class="hint">Play a few rounds of 🥊 This or That (V), a ⚔️ Showdown, or pick from 3 choices, and the winners show up here.</div>`}</div>
  </div>`;
  const ch = el.querySelector(".charts");
  if (ch) ch.insertAdjacentHTML("afterend", html); else el.insertAdjacentHTML("beforeend", html);
};
async function copySona() {
  const s = catsona();
  const text = `My gaming cat-sona: ${s.ic} ${s.name}. ${s.desc}\n` + funFacts().map(([ic, t]) => `${ic} ${t}`).join("\n");
  try { await navigator.clipboard.writeText(text); }
  catch { const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); }
  toast("Copied! Go show your friends :3"); snd(() => sfx("pop"));
}

/* ================================================================ trophies */
TROPHIES.push(
  {id: "pets25",    ic: "🐈", name: "Good kitty",            desc: "Pet the cat 25 times",                     test: c => (c.pets || 0) >= 25},
  {id: "pets100",   ic: "💗", name: "Certified cat person",  desc: "Pet the cat 100 times",                    test: c => (c.pets || 0) >= 100},
  {id: "named",     ic: "📛", name: "What's in a name",      desc: "Give your cat a name",                     test: () => !!(PREFS.cat && PREFS.cat.name && PREFS.cat.name !== "Biscuit")},
  {id: "dressup",   ic: "🎩", name: "Dress-up time",         desc: "Put 5 different hats on your cat",         test: c => Object.keys(c.hats || {}).length >= 5},
  {id: "napper",    ic: "💤", name: "Let sleeping cats lie", desc: "Come back to find the cat napping",        test: c => (c.wakes || 0) >= 1},
  {id: "rulebreak", ic: "🚨", name: "Rule breaker",          desc: "Press the button you shouldn't, 10 times", test: c => (c.dnp || 0) >= 10},
  {id: "ducks",     ic: "🦆", name: "Duck wrangler",         desc: "Catch 5 ducks in silly or chaos mode",     test: c => (c.ducks || 0) >= 5},
  {id: "disco",     ic: "🪩", name: "Dance floor legend",    desc: "Find the secret disco",                    test: c => (c.disco || 0) >= 1},
  {id: "cookies",   ic: "🥠", name: "Crumbs everywhere",     desc: "Open 10 fortune cookies",                  test: c => (c.fortunes || 0) >= 10},
  {id: "oracle",    ic: "🔮", name: "Seeker of truth",       desc: "Ask the cat 10 questions",                 test: c => (c.oracle || 0) >= 10},
  {id: "retro",     ic: "🕹️", name: "Insert coin",           desc: "Try retro mode",                           test: c => !!(c.modes && c.modes.retro)},
  {id: "catdecide", ic: "🐾", name: "In the cat we trust",   desc: "Let the cat decide from 3 choices",        test: c => (c.catDecides || 0) >= 1},
);

/* ================================================================ wiring */
on("key", e => {
  const k = e.key.toLowerCase();
  if (k === "a") { e.preventDefault(); askCat(); }   // or the "a" would land in the question box
  else if (k === "c") { e.preventDefault(); fortuneCookie(); }
});
const _openSettingsSilly = openSettings;
openSettings = function () { _openSettingsSilly(); renderCatSettings(); };
on("fxMode", () => { applyLabels(); renderCat(); });

// DOM that has to exist before init() binds things
(() => {
  const svg = $(".brand > svg.cat"), w = document.createElement("span");
  w.className = "catwrap"; w.title = "Pet the cat!";
  svg.replaceWith(w); w.append(svg);
  w.insertAdjacentHTML("beforeend", `<span class="cathat" id="catHat"></span><span class="catbubble" id="catBubble" role="status"></span>`);
  $("#fxBtn").insertAdjacentHTML("beforebegin", `<button class="icon-btn theme-btn" id="askBtn" title="Ask the cat (A)"><span>🔮</span></button>
    <button class="icon-btn theme-btn" id="cookieBtn" title="Fortune cookie (C)"><span>🥠</span></button>`);
  $("#filters").insertAdjacentHTML("beforeend", `<div class="fgroup dnpgroup"><button class="dnpbtn" id="dnpBtn" title="Do not press">DO NOT<br>PRESS</button></div>`);
  $(".keys").insertAdjacentHTML("beforeend", `<span class="kbd2">A</span><span>Ask the cat a question</span><span class="kbd2">C</span><span>Fortune cookie</span>`);
  $("#sFx").closest(".field").insertAdjacentHTML("afterend", `<div class="field" id="catField">
    <label>Your cat</label>
    <div class="row" style="gap:12px;flex-wrap:wrap"><input class="num" id="sCatName" maxlength="24" placeholder="Biscuit" style="flex:1;min-width:160px" aria-label="Cat name">
      <label class="toggle" style="flex:none"><input type="checkbox" id="sChatty"><span class="sw"></span>Chatty (speech bubbles)</label></div>
    <div class="sublabel">Hat</div>
    <div class="hats" id="sHats"></div>
    <div class="hint">Pet the cat by clicking it (top left). New hats unlock with trophies, seasons and a few secrets :3</div></div>`);
  document.body.insertAdjacentHTML("beforeend", `
    <dialog id="cookieDlg" style="width:min(440px,92vw)"><div class="dh"><svg class="cat"><use href="#cat"/></svg><h3>Fortune cookie</h3><button class="icon-btn" data-dlg-close>✕</button></div><div class="db" id="cookieBody"></div></dialog>
    <dialog id="askDlg" style="width:min(480px,92vw)"><div class="dh"><svg class="cat"><use href="#cat"/></svg><h3>Ask the cat</h3><button class="icon-btn" data-dlg-close>✕</button></div>
      <div class="db"><div class="askout" id="askOut"></div><div class="row" style="gap:8px"><input class="num" id="askQ" placeholder="Should I play something spooky?" maxlength="160" style="flex:1"><button class="btn primary" id="askGo">Ask</button></div></div></dialog>`);
  ["mousemove", "keydown", "mousedown", "wheel", "touchstart"].forEach(ev => document.addEventListener(ev, wake, {passive: true, capture: true}));
})();

on("init", () => {
  catPrefs(); renderCat(); applyLabels(); scheduleDucks();
  $(".catwrap").addEventListener("click", pet);
  $("#askBtn").onclick = askCat;
  $("#cookieBtn").onclick = fortuneCookie;
  $("#dnpBtn").onclick = doNotPress;
  $("#askGo").onclick = doAsk;
  $("#askQ").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); doAsk(); } });
  document.addEventListener("click", e => {
    if (e.target.closest("[data-dlg-close]")) e.target.closest("dialog").close();
    const show1 = e.target.closest("[data-cookie-show], [data-ask-show]");
    if (show1) {
      const g = BYID.get(+(show1.dataset.cookieShow || show1.dataset.askShow));
      e.target.closest("dialog")?.close();
      if (g) { show(g); $("#main").scrollTo({top: 0, behavior: "smooth"}); }
    }
    if (e.target.closest("[data-cookie-again]")) fortuneCookie();
    if (e.target.id === "catDecide") catDecide();
    if (e.target.id === "copySona") copySona();
    const lb = e.target.closest(".board .lb");
    if (lb) { const g = BYID.get(+lb.dataset.id); if (g) { show(g); $("#main").scrollTo({top: 0, behavior: "smooth"}); } }
  });
  $("#sCatName").addEventListener("input", e => { catPrefs().name = e.target.value.trim().slice(0, 24) || "Biscuit"; savePrefs(); checkTrophies(); });
  $("#sCatName").addEventListener("change", () => say(`hi! i'm ${catName()} now :3`, 2600, true));
  $("#sChatty").onchange = e => { catPrefs().chatty = e.target.checked; savePrefs(); if (!e.target.checked) $("#catBubble").classList.remove("show"); else say("yay, i can talk again!", 2200); };
  $("#sHats").onclick = e => { const b = e.target.closest("[data-hat]"); if (b) wearHat(b.dataset.hat); };
  setInterval(() => {
    if (!napping && Date.now() - lastActive > 180000 && document.visibilityState === "visible") { napping = true; renderCat(); }
  }, 10000);
  setTimeout(() => say(line("hello"), 3600), 1400);
  renderTrophyCount();
});
