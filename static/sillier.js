"use strict";
/* =====================================================================
   sillier.js: even more silly stuff, plus the hooks for the tray icon.
   Looks and sounds only: nothing in here changes the odds.
   · 🎟️ a sticker album: stickers drop after picks, ducks and cookies
   · 👀 the cat's eyes follow your mouse
   · 🤫 secret words in the search box (try saying hi to the cat)
   · 🙈 a cat peeks in if you got a pick but haven't played it
   · 🔔 trayApi: what the tray icon menu calls
   ===================================================================== */

/* ================================================================ 🎟️ STICKERS */
const STICKERS = [
  {id: "loaf",    ic: "🍞", name: "Loaf Mode",        r: "c"}, {id: "yarn",   ic: "🧶", name: "Yarn Ball",      r: "c"},
  {id: "fish",    ic: "🐟", name: "Fish Snack",       r: "c"}, {id: "box",    ic: "📦", name: "Box Inspector",  r: "c"},
  {id: "mug",     ic: "☕", name: "Cozy Mug",         r: "c"}, {id: "die",    ic: "🎲", name: "Lucky Die",      r: "c"},
  {id: "sock",    ic: "🧦", name: "Lost Sock",        r: "c"}, {id: "owl",    ic: "🌙", name: "Night Owl",      r: "c"},
  {id: "crumb",   ic: "🍪", name: "Cookie Crumb",     r: "c"}, {id: "plant",  ic: "🪴", name: "Desk Plant",     r: "c"},
  {id: "balloon", ic: "🎈", name: "Party Balloon",    r: "c"}, {id: "paw",    ic: "🐾", name: "Paw Print",      r: "c"},
  {id: "hat",     ic: "🎩", name: "The Hat",          r: "r"}, {id: "duck",   ic: "🦆", name: "Duck Friend",    r: "r"},
  {id: "orb",     ic: "🔮", name: "Crystal Ball",     r: "r"}, {id: "stick",  ic: "🕹️", name: "Old Joystick",   r: "r"},
  {id: "rainbow", ic: "🌈", name: "Double Rainbow",   r: "r"}, {id: "cake",   ic: "🧁", name: "Birthday Cupcake", r: "r"},
  {id: "space",   ic: "🪐", name: "Space Cat",        r: "r"}, {id: "guitar", ic: "🎸", name: "Air Guitar",     r: "r"},
  {id: "royal",   ic: "👑", name: "Royal Loaf",       r: "l"}, {id: "disco",  ic: "🪩", name: "Disco Legend",   r: "l"},
  {id: "dragon",  ic: "🐉", name: "Hoard Dragon",     r: "l"}, {id: "golden", ic: "✨", name: "Golden Paw",     r: "l"},
];
const RARITY = {c: "Common", r: "Rare", l: "Legendary"};
const stickers = () => (PREFS.stickers = PREFS.stickers || {});
function dropSticker(chance, why) {
  if (Math.random() >= chance) return null;
  const roll = Math.random(), r = roll < 0.05 ? "l" : roll < 0.3 ? "r" : "c";
  const s = pickOne(STICKERS.filter(x => x.r === r)), have = stickers(), isNew = !have[s.id];
  have[s.id] = (have[s.id] || 0) + 1;
  savePrefs(); checkTrophies();
  showSticker(s, isNew, why);
  return s;
}
function showSticker(s, isNew, why) {
  $(".stickerdrop")?.remove();
  const el = document.createElement("div");
  el.className = `stickerdrop r-${s.r}`;
  el.innerHTML = `<div class="stk">${s.ic}</div><div><small>${isNew ? "✨ New sticker!" : "Sticker (you have " + stickers()[s.id] + ")"}${why ? " · " + esc(why) : ""}</small>
    <b>${esc(s.name)}</b><span class="rar">${RARITY[s.r]}</span></div>`;
  el.onclick = () => { el.remove(); document.querySelector('[data-tab="stats"]')?.click(); setTimeout(() => $("#album")?.scrollIntoView({behavior: "smooth"}), 150); };
  el.title = "Open your sticker album";
  document.body.appendChild(el);
  snd(() => s.r === "l" ? sfx("trophy") : sfx("pop"));
  if (s.r === "l" && !reducedMotion()) confetti(60);
  setTimeout(() => el.classList.add("out"), 3800);
  setTimeout(() => el.remove(), 4400);
}
function albumHTML() {
  const have = stickers(), got = STICKERS.filter(s => have[s.id]).length;
  return `<div class="chartcard album" id="album"><h3>🎟️ Sticker album <span class="dim">${got} of ${STICKERS.length}</span></h3>
    <div class="hint" style="margin:-4px 0 10px">Stickers drop now and then after a pick, a caught duck or a fortune cookie.</div>
    <div class="stickers">${STICKERS.map(s => have[s.id]
      ? `<div class="stkcard r-${s.r}" title="${esc(s.name)} · ${RARITY[s.r]}"><span class="stk">${s.ic}</span><span class="nm">${esc(s.name)}</span>${have[s.id] > 1 ? `<span class="x">×${have[s.id]}</span>` : ""}</div>`
      : `<div class="stkcard missing r-${s.r}" title="Not found yet (${RARITY[s.r]})"><span class="stk">?</span><span class="nm">${RARITY[s.r]}</span></div>`).join("")}</div></div>`;
}
const _statsTabSillier = TABS.stats;
TABS.stats = el => {
  _statsTabSillier(el);
  const row = el.querySelector(".funrow");
  if (row) row.insertAdjacentHTML("afterend", albumHTML()); else el.insertAdjacentHTML("beforeend", albumHTML());
};
on("picked", () => dropSticker(0.18, "for picking"));
const _catchDuckSillier = catchDuck;
catchDuck = function (d) { const fresh = !d.dataset.caught; _catchDuckSillier(d); if (fresh) setTimeout(() => dropSticker(0.3, "the duck dropped it"), 500); };
const _fortuneSillier = fortuneCookie;
fortuneCookie = function () { _fortuneSillier(); setTimeout(() => dropSticker(0.1, "it was in the cookie"), 1300); };

/* ================================================================ 👀 THE CAT WATCHES YOUR MOUSE */
let eyeRAF = 0, eyeX = 0, eyeY = 0;
document.addEventListener("mousemove", e => {
  eyeX = e.clientX; eyeY = e.clientY;
  if (eyeRAF) return;
  eyeRAF = requestAnimationFrame(() => {
    eyeRAF = 0;
    const svg = $(".catwrap .cat"); if (!svg) return;
    const r = svg.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height * 0.55;
    const dx = eyeX - cx, dy = eyeY - cy, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 260) * 2.2;
    svg.style.setProperty("--ex", (dx / d * k).toFixed(2) + "px");
    svg.style.setProperty("--ey", (dy / d * k * 0.8).toFixed(2) + "px");
  });
}, {passive: true});

/* ================================================================ 🤫 SECRET WORDS (type them in the search box) */
const SECRETS = {
  "meow":     () => { snd(meow); say("meow? MEOW! 🐱", 2400, true); },
  "pspsps":   () => { bounceCat("zoom"); snd(meow); say(pickOne(["you called? 👀", "*comes running* yes??", "i heard pspsps!!"]), 2600, true); },
  "boop":     () => { bounceCat("boop"); snd(() => tone({f: 1200, to: 1800, d: 0.08, type: "sine", v: 0.1})); say("boop! 👃✨", 2000, true); },
  "party":    () => { if (!reducedMotion()) (fxMode() === "silly" ? emojiRain(30) : confetti(90)); snd(() => sfx("win")); say("PARTY!!! 🎉", 2600, true); },
  "treat":    () => { cnt("treats", 1); savePrefs(); snd(purr); if (!reducedMotion()) burst($(".catwrap"), ["🐟", "💗", "✨"], 8); say(pickOne(["a treat?! for me?! 🐟", "*crunch crunch* thank you!!", "you are my favorite human"]), 2600, true); },
  "good cat": () => { snd(purr); say("i know :3 💖", 2200, true); },
  "nap":      () => { say("ok… just a little one… 💤", 1800, true); setTimeout(() => { napping = true; lastActive = Date.now() - 1e9; renderCat(); }, 1900); },
};
const SECRET_ALIAS = {"treats": "treat", "good kitty": "good cat", "sleep": "nap"};
function bounceCat(cls) { const w = $(".catwrap"); if (!w) return; w.classList.remove(cls); void w.offsetWidth; w.classList.add(cls); setTimeout(() => w.classList.remove(cls), 1200); }
let secretT = 0;
function checkSecret(v) {
  const word = v.trim().toLowerCase(), key = SECRET_ALIAS[word] || word, fn = SECRETS[key];
  if (!fn || LIB.some(g => g.name.toLowerCase().includes(word))) return;   // a real search wins
  clearTimeout(secretT);
  secretT = setTimeout(() => {             // wait a moment, so "nap" doesn't fire while typing "napkin"
    if ($("#q").value.trim().toLowerCase() !== word) return;
    fn();
    const c = C(); c.secrets = c.secrets || {}; c.secrets[key] = 1; savePrefs(); checkTrophies();
    $("#q").value = ""; F.q = ""; apply();
  }, 650);
}

/* ================================================================ 🙈 THE PEEKING CAT
   You got a pick a couple of minutes ago, it's still on screen, and you haven't
   pressed Play. A cat peeks up from the corner. Once per pick.              */
let peekFor = 0, peekAt = 0;
on("picked", g => { peekFor = g.appid; peekAt = Date.now(); });
on("played", () => { peekFor = 0; });
on("logged", () => { peekFor = 0; });
function peek() {
  if (!peekFor || !current || current.appid !== peekFor || view !== "game") return;
  if (Date.now() - peekAt < 150000 || document.visibilityState !== "visible" || document.querySelector("dialog[open]") || fxMode() === "chill" || napping || $(".peek")) return;
  const g = current; peekFor = 0;
  const el = document.createElement("button");
  el.className = "peek"; el.title = "Shoo!";
  el.innerHTML = `<span class="pbub">${esc(pickOne([`so… are you gonna play ${g.name}? 👀`, `${g.name} is waiting for you…`, `psst. ${g.name}. just saying.`, `i can wait. i'm a cat. 👀`]))}</span><svg class="cat"><use href="#cat"/></svg>`;
  el.onclick = () => { el.classList.add("out"); cnt("peeks", 1); savePrefs(); checkTrophies(); say("ok ok, i'm going 🙈", 2000, true); setTimeout(() => el.remove(), 500); };
  document.body.appendChild(el); swapCats();
  snd(() => tone({f: 700, to: 1100, d: 0.15, type: "triangle", v: 0.08}));
  setTimeout(() => { if (el.isConnected) { el.classList.add("out"); setTimeout(() => el.remove(), 500); } }, 12000);
}
setInterval(peek, 10000);

/* ================================================================ 🔔 the tray icon's hooks
   desktop.py's tray menu calls these through the webview.               */
window.trayApi = {
  pick() {
    if (spinning) return {text: "Hold on, the hat is already spinning!"};
    if (!POOL.length) return {text: "Nothing in the hat :( Open the app and loosen a filter?"};
    if (!guard("beforePick", "pick")) return {text: "No take-backs right now! Open the app to see your current pick 😼"};
    const [g] = sample(1), p = ODDS.get(g.appid);
    markSeen([g.appid]); addHistory(g.appid);
    emit("chosen", g, p, {tray: true});
    show(g, p, true);
    emit("picked", g, p, {tray: true});
    computeOdds(); renderTabCounts(); if (tab !== "matches") renderList();
    cnt("trayPicks", 1); savePrefs(); checkTrophies();
    return {appid: g.appid, name: g.name, odds: pct(p || 0) + " odds", installed: !!g.installed, line: fill(pickOne(CAT_LINES.pick.cute), g)};
  },
  play(appid) {
    const g = BYID.get(appid); if (!g) return false;
    if (!current || current.appid !== g.appid) show(g);
    const a = g.installed ? "run" : "install";
    delete PREFS.signals[g.appid]; emit("played", g, a); steam(a, g);
    return true;
  },
  fortune() {
    const f = fortune(); cnt("fortunes", 1); savePrefs(); checkTrophies();
    return {text: f.text + "\nLucky numbers: " + f.nums.join(" · ")};
  },
  pet() {
    const n = cnt("pets", 1); savePrefs(); checkTrophies();
    return {name: catName(), text: n % 25 === 0 ? `${n} pets! you're a certified cat person 💗` : fill(pickOne(CAT_LINES.pet.cute))};
  },
  shown() { lastActive = Date.now(); if (napping) wake(); else setTimeout(() => say(pickOne(["you're back! :3", "hi again!", "*stretches* welcome back"]), 2400), 300); return true; },
};

/* ================================================================ trophies + resets */
TROPHIES.push(
  {id: "stickers10", ic: "🎟️", name: "Sticker collector",  desc: "Collect 10 different stickers",            test: () => STICKERS.filter(s => stickers()[s.id]).length >= 10},
  {id: "stickersAll",ic: "📒", name: "Album complete",      desc: "Collect every sticker",                    test: () => STICKERS.every(s => stickers()[s.id])},
  {id: "legendary",  ic: "🌟", name: "Shiny!",              desc: "Find a legendary sticker",                 test: () => STICKERS.some(s => s.r === "l" && stickers()[s.id])},
  {id: "whisperer",  ic: "🤫", name: "Cat whisperer",       desc: "Find 4 secret words (hint: say hi to the cat in the search box)", test: c => Object.keys(c.secrets || {}).length >= 4},
  {id: "traypick",   ic: "🔔", name: "Pocket picker",       desc: "Pick a game from the tray icon",           test: c => (c.trayPicks || 0) >= 1},
  {id: "peekaboo",   ic: "🙈", name: "Peekaboo",            desc: "Shoo away the peeking cat",                test: c => (c.peeks || 0) >= 1},
);
on("cleared", what => { if (what === "trophies" || what === "everything") delete PREFS.stickers; });

on("init", () => { $("#q").addEventListener("input", e => checkSecret(e.target.value)); });
