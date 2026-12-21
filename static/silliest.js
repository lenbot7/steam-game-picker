"use strict";
/* =====================================================================
   silliest.js: the silliest batch yet
   · 🐟 treats: earn them by playing, feed the cat, watch it get chonky
   · 🥚 eggs that hatch into critters, and a buddy who sits by the cat
   · 🐾 a new spinner: the cat swats games off the table until one is left
   · 🔊 the cat can read your pick out loud
   · 🧸 more toys: cat care, love letters, name scramble, more or less,
     horoscope, meowsic, receipts
   · 🎁 your year in paws, 🐈 zoomies, 🎂 game birthdays, 🧠 cat IQ,
     💧 water breaks, 🫥 screensaver, 🎆 New Year, new hats, lots more
     things for the cat to say
   Looks and sounds only, except two tiny nudges you can see on the card:
   🎂 a game's birthday and 🔮 today's lucky game.
   ===================================================================== */

/* ================================================================ 🐟 TREATS + CHONK */
const PANTRY0 = {treats: 3, fed: [], total: 0, egg: 0, critters: [], buddy: null, iq: 0};
function pantry() {
  const P = PREFS.pantry = PREFS.pantry || {};
  for (const [k, v] of Object.entries(PANTRY0)) if (!(k in P)) P[k] = Array.isArray(v) ? [] : v;
  return P;
}
const CHONK = ["Slim", "Healthy", "Chonky", "Very chonky", "Absolute unit"];
function chonk() {
  const P = pantry(), now = NOW();
  P.fed = P.fed.filter(t => now - t < 14 * DAY);
  const v = P.fed.reduce((s, t) => s + decay(t, 4), 0);
  const lvl = v < 2 ? 0 : v < 5 ? 1 : v < 10 ? 2 : v < 16 ? 3 : 4;
  return {v, lvl, name: CHONK[lvl]};
}
function applyChonk() { const w = $(".catwrap"); if (w) w.style.setProperty("--chonk", chonk().lvl); }
function giveTreats(n, quiet) {
  const P = pantry();
  P.treats = Math.min(999, P.treats + n);
  const w = $(".catwrap");
  if (!quiet && w && !reducedMotion()) { const r = w.getBoundingClientRect(); particle(`+${n} 🐟`, r.left + r.width / 2, r.bottom - 6, "treatpop", {}); }
  savePrefs(); renderCareIfOpen();
}
const NOM_LINES = ["nom nom nom 🐟", "*crunch crunch*", "mmm, fishy :3", "more pls", "best. snack. ever.", "*happy chewing noises*", "you're my favorite human 💗", "5 stars, would eat again"];
let feedTimes = [];
function feedCat(fromTray) {
  const P = pantry(), now = Date.now();
  if (P.treats < 1) {
    const text = "no treats left 🥺 play a game to earn more!";
    if (!fromTray) { say(text, 2800, true); snd(() => sfx("nope")); }
    return {ok: false, text};
  }
  feedTimes = feedTimes.filter(t => now - t < 60000);
  if (feedTimes.length >= 5) {
    const text = "i'm stuffed 😵 maybe in a minute";
    if (!fromTray) say(text, 2600, true);
    return {ok: false, text};
  }
  feedTimes.push(now);
  const before = chonk().lvl;
  P.treats--; P.fed.push(nowS()); P.total++;
  const after = chonk().lvl;
  const text = after > before ? `${catName()} is now ${CHONK[after].toLowerCase()}! 🐈` : pickOne(NOM_LINES);
  if (!fromTray) {
    say(text, 2600, true);
    snd(() => { tone({f: 540, to: 380, d: 0.08, type: "triangle", v: 0.1}); tone({f: 580, to: 400, d: 0.08, type: "triangle", v: 0.1, at: 0.15}); tone({f: 520, to: 360, d: 0.1, type: "triangle", v: 0.09, at: 0.3}); });
    const w = $(".catwrap");
    if (w) { if (!reducedMotion()) burst(w, ["🐟", "✨", "💗"], 7); w.classList.remove("nom"); void w.offsetWidth; w.classList.add("nom"); }
  }
  cnt("feeds", 1); warmEgg(1); applyChonk(); savePrefs(); checkTrophies(); renderCareIfOpen();
  return {ok: true, text, treats: P.treats};
}

/* ================================================================ 🥚 EGGS + CRITTERS */
const EGG_AT = 20;
const CRITTERS = [
  {id: "hamster", ic: "🐹", name: "hamster", r: "c", say: "squeak"},   {id: "chick", ic: "🐤", name: "chick", r: "c", say: "peep peep"},
  {id: "frog", ic: "🐸", name: "frog", r: "c", say: "ribbit"},         {id: "bunny", ic: "🐰", name: "bunny", r: "c", say: "*nose wiggle*"},
  {id: "snail", ic: "🐌", name: "snail", r: "c", say: "...hi..."},     {id: "turtle", ic: "🐢", name: "turtle", r: "c", say: "*slow wave*"},
  {id: "bee", ic: "🐝", name: "bee", r: "c", say: "bzzz"},             {id: "mouse", ic: "🐭", name: "mouse", r: "c", say: "eep!"},
  {id: "hedgehog", ic: "🦔", name: "hedgehog", r: "r", say: "*huff*"}, {id: "penguin", ic: "🐧", name: "penguin", r: "r", say: "*waddle waddle*"},
  {id: "otter", ic: "🦦", name: "otter", r: "r", say: "*holds your hand*"}, {id: "fox", ic: "🦊", name: "fox", r: "r", say: "yip!"},
  {id: "owl", ic: "🦉", name: "owl", r: "r", say: "hoo?"},             {id: "octopus", ic: "🐙", name: "octopus", r: "r", say: "*waves 8 times*"},
  {id: "seal", ic: "🦭", name: "seal", r: "r", say: "arf arf"},        {id: "sloth", ic: "🦥", name: "sloth", r: "l", say: "...zzz..."},
  {id: "dragon", ic: "🐉", name: "tiny dragon", r: "l", say: "*smol roar*"}, {id: "unicorn", ic: "🦄", name: "unicorn", r: "l", say: "*sparkles*"},
];
const NAME_A = ["Mo", "Pi", "Bun", "Nu", "Ki", "Lo", "Pud", "To", "Wig", "Bea", "Zu", "Fen", "Mar", "Pip", "Cho", "Lu", "Dum", "Bis", "Tof", "Wa"];
const NAME_B = ["chi", "ppy", "bble", "nut", "ster", "kins", "doodle", "mi", "bo", "fu", "lly", "mp", "ttle", "zzle", "mble", "co", "nks", "ffin"];
const NAME_C = ["Brave", "Sleepy", "Third", "Snack Thief", "Magnificent", "Wobbly", "Unbothered", "Tiny", "Very Polite", "Chaotic"];
const critterName = () => pickOne(NAME_A) + pickOne(NAME_B) + (Math.random() < 0.2 ? " the " + pickOne(NAME_C) : "");
const speciesOf = c => CRITTERS.find(x => x.id === c.id) || CRITTERS[0];
function warmEgg(n) {
  const P = pantry(), was = P.egg;
  P.egg = Math.min(EGG_AT, P.egg + n);
  if (was < EGG_AT && P.egg >= EGG_AT) {
    setTimeout(() => notifyAnywhere("🥚 Egg alert", "An egg is ready to hatch! Open the toy box → Cat care.", "psst… the egg is wiggling! 🥚 (toy box, Cat care)"), 900);
  }
  renderEggDot(); savePrefs(); renderCareIfOpen();
}
function hatch() {
  const P = pantry(); if (P.egg < EGG_AT) return null;
  const roll = Math.random(), r = roll < 0.07 ? "l" : roll < 0.35 ? "r" : "c";
  const sp = pickOne(CRITTERS.filter(c => c.r === r));
  const cr = {id: sp.id, name: critterName(), t: nowS(), shiny: Math.random() < 0.06};
  P.critters.push(cr); P.egg = 0;
  if (P.buddy == null) P.buddy = P.critters.length - 1;
  cnt("hatched", 1); savePrefs(); checkTrophies(); renderEggDot(); renderBuddy();
  return cr;
}
function renderEggDot() { $("#toyBtn")?.classList.toggle("eggready", pantry().egg >= EGG_AT); }
function renderBuddy() {
  const P = pantry(), c = P.critters[P.buddy];
  let el = $("#buddy");
  if (!el) { $(".catwrap")?.insertAdjacentHTML("afterend", `<button class="buddy" id="buddy" hidden></button>`); el = $("#buddy"); }
  if (!el) return;
  if (!c) { el.hidden = true; return; }
  const sp = speciesOf(c);
  el.hidden = false; el.textContent = sp.ic; el.classList.toggle("shiny", !!c.shiny);
  el.title = `${c.name} the ${c.shiny ? "shiny " : ""}${sp.name}`; el.setAttribute("aria-label", el.title);
}
function pokeBuddy() {
  const P = pantry(), c = P.critters[P.buddy], el = $("#buddy"); if (!c || !el) return;
  const sp = speciesOf(c);
  el.classList.remove("hop"); void el.offsetWidth; el.classList.add("hop");
  snd(() => { tone({f: 1300 + Math.random() * 500, to: 1900, d: 0.07, type: "sine", v: 0.08}); tone({f: 1700, to: 2300, d: 0.06, type: "sine", v: 0.06, at: 0.09}); });
  say(pickOne([`${c.name}: ${sp.say}`, `${c.name} says hi!`, `${c.name} did a little dance`, `${c.name} wants a snack too`, `${c.name} is vibing`, `${c.name} thinks you should play something`]), 2200, true);
  cnt("buddyPokes", 1); savePrefs();
}
on("logged", (g, e) => {
  if (e.backfill) return;
  if (e.how === "steam") { giveTreats(1, true); warmEgg(1); }   // spotted later in Steam's playtime: quietly
  else { giveTreats(2); warmEgg(3); }
});
on("picked", () => { warmEgg(1); if (C().picks % 3 === 0) giveTreats(1); });
on("duel", () => { if (Math.random() < 0.25) warmEgg(1); });
const _rateSessionS = rateSession;
rateSession = function (it, v) { _rateSessionS(it, v); giveTreats(1); warmEgg(2); };
const _catchDuckS = catchDuck;
catchDuck = function (d) { const fresh = !d.dataset.caught; _catchDuckS(d); if (fresh) giveTreats(1); };

/* ================================================================ 🐾 THE SWAT SPINNER
   Seven games on the table. The cat knocks them off, one by one, until only
   your pick is left. As cats do.                                          */
async function swatSpin(g, filter) {
  const others = sample(6, x => x.appid !== g.appid && (!filter || filter(x)));
  const cards = [...others, g].sort(() => Math.random() - 0.5);
  if (cards.length < 2) return;
  const box = $("#result");
  box.innerHTML = `<div class="swat"><div class="swtable">${cards.map(x => `<div class="swcard" data-id="${x.appid}">${thumb(x)}<b>${esc(x.name)}</b></div>`).join("")}</div>
    <div class="paw" aria-hidden="true">🐾</div><div class="swlabel">${esc(catName())} is deciding…</div></div>`;
  swapCats();
  const wrap = box.querySelector(".swat"), paw = box.querySelector(".paw");
  const victims = cards.filter(x => x.appid !== g.appid);
  await sleep(380);
  for (let i = 0; i < victims.length; i++) {
    const el = box.querySelector(`.swcard[data-id="${victims[i].appid}"]`); if (!el) continue;
    const r = el.getBoundingClientRect(), br = wrap.getBoundingClientRect();
    paw.style.left = (r.left - br.left + r.width * (0.3 + Math.random() * 0.4)) + "px";
    paw.style.top = (r.top - br.top + r.height * 0.45) + "px";
    paw.classList.add("show");
    await sleep(190);
    paw.classList.remove("hit"); void paw.offsetWidth; paw.classList.add("hit");
    el.classList.add(Math.random() < 0.5 ? "flyl" : "flyr");
    emit("spinTick"); snd(() => noise({d: 0.07, v: 0.22, hp: 1400}));
    await sleep(Math.max(130, 320 - i * 30));
  }
  paw.classList.remove("show");
  box.querySelector(`.swcard[data-id="${g.appid}"]`)?.classList.add("winner");
  box.querySelector(".swlabel").textContent = pickOne(["…this one stays on the table.", "…the cat has spared this one.", "…and the survivor is:"]);
  await sleep(700);
}
SPINNERS.swat = swatSpin;

/* ================================================================ 🔊 THE CAT READS YOUR PICK OUT LOUD */
const canSpeak = () => "speechSynthesis" in window && typeof SpeechSynthesisUtterance === "function";
function speakPick(g) {
  if (!catPrefs().speak || !fxPrefs().sound || !canSpeak()) return;
  const m = fxMode(), name = g.name.replace(/[™®©]/g, "");
  const intro = m === "retro" ? "Player one. Your game is" : m === "chaos" ? pickOne(["The void has chosen", "Behold", "It is decided"])
    : m === "chill" ? pickOne(["Maybe", "How about"]) : pickOne(["Meow! Tonight you play", "The cat has spoken:", "Ooh, how about", "Purr. Let's play", "Mrrp! It's"]);
  try {
    const u = new SpeechSynthesisUtterance(`${intro} ${name}!`);
    u.pitch = m === "retro" ? 0.3 : m === "chill" ? 1.1 : 1.8;
    u.rate = m === "chaos" ? 1.35 : m === "chill" ? 0.9 : 1.05;
    u.volume = Math.min(1, (fxPrefs().volume ?? 55) / 70);
    speechSynthesis.cancel(); speechSynthesis.speak(u);
    cnt("speaks", 1); checkTrophies();
  } catch (e) { console.error("speech", e); }
}
on("picked", g => setTimeout(() => speakPick(g), 350));

/* ================================================================ 💬 MORE THINGS FOR THE CAT TO SAY */
const hasT = (g, ...ts) => { const T = traitsOf(g); return ts.some(t => T.has(t)); };
const QUIPS = [
  [g => !g.playtime, ["a fresh one! no spoilers pls", "never played? ooh, a mystery", "new game smell ✨", "first time? i'll be gentle"]],
  [g => g.playtime >= 6000, ["again?! you two should just get married", "{h} in and still going. respect", "this one again? comfort food, i get it"]],
  [g => g.playtime >= 1200 && g.playtime < 6000, ["an old friend :3", "back to {game}, cozy", "you know this one by heart"]],
  [g => !g.installed, ["time for a download snack break 🍪", "start the download, i'll guard it", "downloading… perfect time for a stretch"]],
  [g => hasT(g, "Horror", "Psychological Horror", "Survival Horror"), ["i'll be under the desk if you need me", "lights on? lights on.", "i'm not scared. you're scared."]],
  [g => hasT(g, "Cozy", "Relaxing", "Wholesome", "Cute"), ["ooh cozy, i'll get the blanket", "tea and {game}? perfect", "maximum coziness achieved"]],
  [g => hasT(g, "Roguelike", "Roguelite", "Action Roguelike"), ["you WILL die. it's fine.", "one more run. famous last words", "this time for sure"]],
  [g => hasT(g, "Souls-like", "Difficult"), ["deep breaths. you've got this", "i believe in you (from a safe distance)", "git gud? no. have fun."]],
  [g => hasT(g, "Puzzle", "Logic"), ["big brain time 🧠", "i'd help but i only know how to knock things off tables"]],
  [g => hasT(g, "Racing"), ["vroom vroom", "seatbelt on, whiskers back"]],
  [g => hasT(g, "Co-op", "Online Co-op", "Online Co-Op", "Multiplayer", "Multi-player"), ["call your friends! or me. i'm here.", "teamwork makes the dream work"]],
  [g => hasT(g, "Space", "Sci-fi"), ["to the stars! 🚀", "i'll run the snack station"]],
  [g => hasT(g, "Farming Sim", "Life Sim", "Building", "City Builder"), ["build me a little house too pls", "crops! :3"]],
  [g => hasT(g, "Strategy", "Turn-Based", "Grand Strategy", "4X"), ["one more turn… i know you", "cancel your evening plans"]],
  [g => hasT(g, "Open World", "Exploration"), ["go get lost (in a good way)", "pack snacks, it's a big world"]],
  [g => hasT(g, "Platformer", "Metroidvania"), ["jump jump jump!", "i'm also great at jumping. just saying"]],
  [g => hasT(g, "Story Rich", "Visual Novel", "Narrative"), ["grab tissues, just in case", "story time! i'll sit on your lap"]],
  [g => hasT(g, "Survival"), ["remember to eat. in the game AND in real life", "don't forget the campfire"]],
  [g => g.release_year && g.release_year < 2010, ["a classic! older than me", "vintage pick 🍷"]],
  [g => g.median_playtime > 0 && g.median_playtime < 180, ["quick one, perfect", "in and out, like a cat through a door"]],
  [g => g.median_playtime >= 3000, ["see you in a few weeks", "this is a commitment. are you ready?"]],
];
function contextQuip(g) {
  const sets = QUIPS.filter(([test]) => { try { return test(g); } catch { return false; } });
  if (!sets.length) return null;
  return pickOne(pickOne(sets)[1]).replace(/\{game\}/g, g.name).replace(/\{h\}/g, fmtHours(g.playtime));
}
const _lineS = line;
line = function (kind, g) {
  if (kind === "pick" && g && ["cute", "silly", "chill"].includes(fxMode()) && Math.random() < 0.45) {
    const q = contextQuip(g); if (q) return fxMode() === "chill" ? q.replace(/!+/g, ".") : q;
  }
  return _lineS(kind, g);
};
on("rerollReason", (g, kind) => setTimeout(() => say(pickOne({
  game: ["noted. not that one", "ok, that one goes in the naughty corner"], kind: ["got it, something different then", "mood noted 📝"],
  long: ["short and sweet, got it ⚡", "quick ones coming up"], short: ["something meaty, coming up 🍖", "big game energy, got it"],
  install: ["installed only, got it 📦", "no downloads, no problem"], beaten: ["you BEAT it?? proud of you 🏁", "congrats!! 🎉"],
}[kind] || ["noted :3"]), 2400), 300));
on("revealed", (g, a) => setTimeout(() => say(pickOne([`oh, ${g.name} instead of ${a.name}? noted 👀`, "you went rogue! i'm learning", `${g.name}, huh. interesting choice`]), 3200), 900));

/* ================================================================ 🧸 NEW TOYS */
const _toysOld = {...TOYS};
for (const k of Object.keys(TOYS)) delete TOYS[k];
Object.assign(TOYS, {care: {ic: "🐟", name: "Cat care"}}, _toysOld, {
  letters:  {ic: "💌", name: "Letters"},
  scramble: {ic: "🔤", name: "Scramble"},
  hilo:     {ic: "📈", name: "More or less"},
  horo:     {ic: "🔮", name: "Horoscope"},
  piano:    {ic: "🎹", name: "Meowsic"},
  receipt:  {ic: "🧾", name: "Receipt"},
});
toyNow = "care";
const gamesOnly = () => LIB.filter(g => g.type === "game" || g.type === "unknown");
function renderCareIfOpen() { if ($("#toyDlg")?.open && toyNow === "care") renderCare(); }

/* ---------------------------------------------------------- 🐟 cat care */
function critterCard(c, i, buddy) {
  const sp = speciesOf(c);
  return `<div class="critter ${c.shiny ? "shiny" : ""} ${buddy ? "on" : ""}" data-critter="${i}" title="Hatched ${esc(ago(c.t))}">
    <span class="cr-ic">${sp.ic}</span><b>${esc(c.name)}</b><span class="dim">${c.shiny ? "✨ shiny " : ""}${esc(sp.name)}</span>
    <button class="linkbtn" data-buddy="${i}">${buddy ? "⭐ your buddy" : "make buddy"}</button></div>`;
}
function renderCare() {
  const P = pantry(), ch = chonk(), name = catName(), ready = P.egg >= EGG_AT;
  $("#toyBody").innerHTML = `<div class="care">
    <div class="carecat"><span class="carecatwrap" style="--chonk:${ch.lvl}"><svg class="cat"><use href="#cat"/></svg></span>
      <div class="caremid"><b>${esc(name)}</b> <span class="dim">· ${ch.name}</span>
        <div class="chonkbar" title="Chonk-o-meter">${CHONK.map((c, i) => `<i class="${i <= ch.lvl ? "on" : ""}" title="${c}"></i>`).join("")}</div>
        <div class="careline">🐟 <b>${P.treats}</b> treat${P.treats === 1 ? "" : "s"} · fed ${P.total} time${P.total === 1 ? "" : "s"}</div></div>
      <button class="btn primary" data-care="feed" ${P.treats < 1 ? "disabled" : ""}>🐟 Feed ${esc(name)}</button></div>
    <div class="toyhint">Earn treats by playing (+2), rating a session (+1), every 3rd pick, catching ducks and zoomies, and winning toy box games. Chonk slowly wears off.</div>
    <div class="eggbox ${ready ? "ready" : ""}"><span class="egg" id="eggIc">🥚</span>
      <div class="eggt"><b>${ready ? "The egg is wiggling!" : "Keeping an egg warm"}</b>
        <div class="eggbar"><i style="width:${Math.round(P.egg / EGG_AT * 100)}%"></i></div>
        <span class="dim">${ready ? "Something wants out." : `${P.egg} / ${EGG_AT} warmth. Picks, plays, ratings and snacks warm it up.`}</span></div>
      ${ready ? `<button class="btn primary" data-care="hatch">🐣 Hatch!</button>` : ""}</div>
    <div id="hatchOut"></div>
    ${P.critters.length ? `<div class="sublabel">🏡 Critter corner (${P.critters.length})</div><div class="critters">${P.critters.map((c, i) => critterCard(c, i, P.buddy === i)).join("")}</div>`
      : `<div class="dim" style="text-align:center;font-weight:700">Critters you hatch will live here :3</div>`}</div>`;
  swapCats();
}
async function doHatch() {
  const egg = $("#eggIc"); if (!egg || pantry().egg < EGG_AT) return;
  egg.classList.add("crack");
  snd(() => { noise({d: 0.08, v: 0.2, hp: 2500}); noise({d: 0.08, v: 0.2, hp: 2500, at: 0.35}); noise({d: 0.12, v: 0.25, hp: 2000, at: 0.7}); });
  await sleep(reducedMotion() ? 50 : 1000);
  const c = hatch(); if (!c) return;
  const sp = speciesOf(c);
  renderCare();
  $("#hatchOut").innerHTML = `<div class="hatched ${c.shiny ? "shiny" : ""}"><span class="cr-ic big">${sp.ic}</span>
    <div><small>${c.shiny ? "✨ A SHINY one! ✨" : sp.r === "l" ? "🌟 Legendary!" : sp.r === "r" ? "Rare!" : "It hatched!"}</small><b>Meet ${esc(c.name)}, a ${c.shiny ? "shiny " : ""}${esc(sp.name)}!</b>
    <span class="dim">${esc(sp.say)}</span></div></div>`;
  snd(() => arp([523, 659, 784, 1047, 1319], {type: "triangle", v: 0.07, d: 0.18, step: 0.08}));
  if (!reducedMotion()) burst($("#hatchOut"), c.shiny ? ["✨", "🌟", "💖"] : ["✨", "🐣", "💗"], 18);
  say(`welcome to the family, ${c.name}! :3`, 3000, true);
}

/* ---------------------------------------------------------- 💌 love letters & breakup notes */
const LETTERS = {
  love: {
    open: ["Dear {game},", "My dearest {game},", "To {game}, with love,"],
    body: ["It's been {hours} together, and I'd do every minute again.", "Other games come and go. You're the one I come back to.",
      "You were there for me on the long nights and the lazy afternoons.", "I've told my friends about you. Some of them even listened.",
      "Every time I press Play, it feels a bit like coming home.", "Remember {when}? I think about it more than I'd admit.",
      "Even my cat knows your loading screen by heart.", "I'm sorry about all the times I alt-tabbed away from you."],
    close: ["Forever your player,", "Yours, one save file at a time,", "See you tonight (probably),", "With all my hit points,"],
  },
  breakup: {
    open: ["Dear {game},", "Hey {game}. We need to talk.", "To {game}, sitting quietly in my library,"],
    body: ["It's not you, it's my backlog.", "I promised I'd make time for you. I never did.", "You deserve someone who'll actually press Play.",
      "Every time I scroll past you, I feel a little guilty.", "I think we both knew this was never going to happen.", "Maybe in another life. Or another sale.",
      "Your store page said {pitch}. I believed it. I still do, a little.", "I keep you installed in my heart, if not on my drive."],
    close: ["Take care of yourself,", "No hard feelings (please),", "It was nice owning you,", "Still technically yours,"],
  },
};
let letterCur = null;
function makeLetter(kind) {
  const games = gamesOnly();
  const pool = kind === "love" ? games.filter(g => g.playtime >= 120 || favSet.has(g.appid)).sort((a, b) => b.playtime - a.playtime).slice(0, 15)
    : games.filter(g => !g.playtime && !hidSet.has(g.appid));
  if (!pool.length) return {kind, g: null};
  const g = pickOne(pool), L = LETTERS[kind];
  const body = [...L.body].filter(b => !(b.includes("{pitch}") && !g.short_description)).sort(() => Math.random() - 0.5).slice(0, 3);
  const when = g.last_played ? `that ${new Date(g.last_played * 1000).toLocaleDateString(undefined, {weekday: "long"})} we stayed up way too late` : "our first evening together";
  const pitch = g.short_description ? `“${g.short_description.split(/(?<=[.!?])\s/)[0].slice(0, 90)}”` : "";
  const fill2 = s => s.replace(/\{game\}/g, g.name).replace(/\{hours\}/g, fmtHours(g.playtime)).replace(/\{when\}/g, when).replace(/\{pitch\}/g, pitch);
  return {kind, g, lines: [fill2(pickOne(L.open)), ...body.map(fill2), fill2(pickOne(L.close)), `— me (and ${catName()}, who helped write this)`]};
}
function renderLetters(kind) {
  if (kind || !letterCur) { letterCur = makeLetter(kind || (letterCur && letterCur.kind) || "love"); if (kind) { cnt("letters", 1); savePrefs(); checkTrophies(); } }
  const L = letterCur;
  $("#toyBody").innerHTML = `<div class="toyhint">Write to the games in your life. 💌 to one you love, 💔 to one you never opened.</div>
    <div class="seg small" style="align-self:center"><button data-letter="love" class="${L.kind === "love" ? "on" : ""}">💌 Love letter</button><button data-letter="breakup" class="${L.kind === "breakup" ? "on" : ""}">💔 Breakup note</button></div>
    ${L.g ? `<div class="letter ${L.kind}">${L.lines.map((x, i) => `<p class="${i === 0 ? "lo" : i === L.lines.length - 1 ? "lsig" : i === L.lines.length - 2 ? "lc" : ""}">${esc(x)}</p>`).join("")}<span class="stamp">${L.kind === "love" ? "💌" : "💔"}</span></div>
      <div class="actions" style="justify-content:center"><button class="btn primary" data-letter="${L.kind}">✍️ Write another</button><button class="btn" data-lettercopy>📋 Copy</button></div>`
    : `<div class="dim" style="text-align:center;font-weight:700">${L.kind === "love" ? "Play something for a couple of hours first, then you'll have someone to write to :3" : "You've played every game you own?! No breakups needed. Impressive."}</div>`}`;
  snd(() => tone({f: 900, to: 1300, d: 0.12, type: "sine", v: 0.05}));
}

/* ---------------------------------------------------------- 🔤 name scramble */
let SCR = null;
function shuffleWord(w) {
  if (w.length < 3) return w;
  let s = w; for (let i = 0; i < 12 && s.toLowerCase() === w.toLowerCase(); i++) s = [...w].sort(() => Math.random() - 0.5).join("");
  return s;
}
const normName = s => s.toLowerCase().replace(/[^a-z0-9]/g, "");
function newScramble() {
  const games = gamesOnly().filter(g => /^[A-Za-z0-9 '&:!.,-]{4,30}$/.test(g.name) && normName(g.name).length >= 5);
  if (!games.length) return (SCR = null);
  const g = pickOne(games);
  return (SCR = {g, scr: g.name.split(/\s+/).map(shuffleWord).join(" ").toUpperCase(), hints: 0, done: false, streak: SCR ? SCR.streak : 0, msg: ""});
}
function renderScramble(fresh) {
  if (fresh || !SCR) newScramble();
  const S = SCR;
  if (!S) { $("#toyBody").innerHTML = `<div class="toyhint">The scramble needs some games with plain names in your library.</div>`; return; }
  const ans = S.g.name, shown = S.done ? ans.toUpperCase() : S.scr;
  $("#toyBody").innerHTML = `<div class="toyhint">The cat knocked the letters of one of your games on the floor. Which game was it? 🔤 ${S.streak ? `<span class="dim">Streak: ${S.streak}</span>` : ""}</div>
    <div class="ltiles ${S.done ? "solved" : ""}">${shown.split(" ").map(w => `<span class="tword">${[...w].map(ch => `<span class="ltile">${esc(ch)}</span>`).join("")}</span>`).join("")}</div>
    ${S.hints && !S.done ? `<div class="dim" style="text-align:center;font-weight:800">Starts with: ${esc(ans.slice(0, Math.min(ans.length - 1, S.hints * 2)))}…</div>` : ""}
    ${S.msg ? `<div class="scrmsg">${esc(S.msg)}</div>` : ""}
    ${S.done ? `<div class="actions" style="justify-content:center"><button class="btn primary" data-scr="next">🔤 Next one</button><button class="btn" data-scr="show">🎲 Show me the game</button></div>`
      : `<div class="row" style="gap:8px;justify-content:center"><input class="num" id="scrIn" placeholder="Type the game's name…" maxlength="40" style="flex:1;max-width:340px" autocomplete="off"><button class="btn primary" data-scr="go">Guess</button></div>
      <div class="actions" style="justify-content:center"><button class="btn small" data-scr="hint">💡 Hint</button><button class="btn small ghost" data-scr="give">🏳️ Give up</button></div>`}`;
  if (!S.done) setTimeout(() => $("#scrIn")?.focus(), 30);
}
function guessScramble() {
  const S = SCR, inp = $("#scrIn"); if (!S || S.done || !inp) return;
  const v = normName(inp.value); if (!v) return;
  if (v === normName(S.g.name)) {
    S.done = true; S.streak++; S.msg = pickOne(["Yes!! 🎉", "You got it! :3", "Big brain 🧠", "Correct! The cat is impressed."]);
    cnt("scrambles", 1); giveTreats(1); checkTrophies();
    snd(() => sfx("win")); if (!reducedMotion()) confetti(50);
  } else {
    S.msg = pickOne(["Nope, try again!", "Not quite :3", "So close? Maybe?", "The cat shakes its head."]);
    snd(() => sfx("nope"));
  }
  renderScramble();
}

/* ---------------------------------------------------------- 📈 more or less */
let HILO = null;
const hiloGames = () => gamesOnly().filter(g => g.playtime >= 10);
function hiloNext(keep) {
  const gs = hiloGames(); if (gs.length < 3) return (HILO = null);
  const a = keep || pickOne(gs);
  let b = pickOne(gs);
  for (let i = 0; i < 30 && (b === a || Math.abs(b.playtime - a.playtime) < Math.max(5, a.playtime * 0.03)); i++) b = pickOne(gs);
  return (HILO = {a, b, streak: keep && HILO ? HILO.streak : 0, state: "ask"});
}
function renderHilo(fresh) {
  if (fresh || !HILO) hiloNext();
  const H = HILO;
  if (!H) { $("#toyBody").innerHTML = `<div class="toyhint">More or less needs at least 3 games you've played a bit.</div>`; return; }
  const card = (g, showH) => `<div class="hlcard">${thumb(g)}<b>${esc(g.name)}</b><span class="hlh">${showH ? esc(fmtHours(g.playtime)) : "???"}</span></div>`;
  $("#toyBody").innerHTML = `<div class="toyhint">Have you played the second game <b>more</b> or <b>less</b> than the first? 📈 <span class="dim">Streak: ${H.streak} · Best: ${C().hlBest || 0}</span></div>
    <div class="hlrow">${card(H.a, true)}<div class="hlvs">VS</div>${card(H.b, H.state !== "ask")}</div>
    ${H.state === "ask" ? `<div class="actions" style="justify-content:center"><button class="btn good" data-hilo="more">⬆ More</button><button class="btn" data-hilo="less">⬇ Less</button></div>`
      : H.state === "right" ? `<div class="scrmsg good">✓ Right! ${esc(H.b.name)}: ${esc(fmtHours(H.b.playtime))}</div>`
      : `<div class="scrmsg">✕ Nope! ${esc(H.b.name)} has ${esc(fmtHours(H.b.playtime))}. Final streak: ${H.streak}</div><div class="actions" style="justify-content:center"><button class="btn primary" data-hilo="again">🔁 Play again</button></div>`}`;
}
function hiloAnswer(more) {
  const H = HILO; if (!H || H.state !== "ask") return;
  const right = more ? H.b.playtime > H.a.playtime : H.b.playtime < H.a.playtime;
  if (right) {
    H.streak++; H.state = "right";
    const c = C(); if (H.streak > (c.hlBest || 0)) c.hlBest = H.streak;
    if (H.streak % 5 === 0) giveTreats(1);
    snd(() => sfx("up")); savePrefs(); checkTrophies();
    renderHilo();
    setTimeout(() => { if (HILO === H && $("#toyDlg").open && toyNow === "hilo") { hiloNext(H.b); HILO.streak = H.streak; renderHilo(); } }, 1100);
  } else { H.state = "wrong"; snd(() => sfx("nope")); savePrefs(); renderHilo(); }
}

/* ---------------------------------------------------------- 🔮 horoscope (+ today's lucky game) */
let LUCKY = {key: "", appid: 0};
function luckyGame() {
  const key = ymd(new Date()) + "|" + LIB.length;
  if (LUCKY.key !== key) {
    const gs = gamesOnly().filter(g => !hidSet.has(g.appid)).sort((a, b) => a.appid - b.appid);
    const rnd = seeded("lucky" + ymd(new Date()));
    LUCKY = {key, appid: gs.length ? gs[Math.floor(rnd() * gs.length)].appid : 0};
  }
  return BYID.get(LUCKY.appid) || null;
}
SCORE_HOOKS.push((g, add) => { const L = luckyGame(); if (L && L.appid === g.appid) add("mood", 1.25, "🔮 Today's lucky game (says your horoscope)"); });
function topTags(n) {
  return sumBy(gamesOnly(), g => specificTags(g).slice(0, 5), g => Math.log2(1 + g.playtime / 60)).filter(x => x[1] > 0).slice(0, n).map(x => x[0]);
}
function horoscope() {
  const d = new Date(), rnd = seeded("horo" + ymd(d) + catName()), pk = a => a[Math.floor(rnd() * a.length)];
  const tops = topTags(3), all = [...new Set(gamesOnly().flatMap(g => specificTags(g).slice(0, 4)))];
  const lucky = luckyGame(), luckyTag = all.length ? pk(all) : "Cozy", hour = 17 + Math.floor(rnd() * 6);
  const sign = tops.length >= 3 ? `☀️ ${tops[0]} sun · 🌙 ${tops[1]} moon · ⬆️ ${tops[2]} rising` : "☀️ Mystery sun · 🌙 Snack moon · ⬆️ Nap rising";
  const lines = [
    pk([`The stars favor ${luckyTag} games today.`, `${luckyTag} energy is strong in your chart today.`, `A ${luckyTag} game is thinking about you right now.`]),
    pk([`Avoid long tutorials after ${hour > 12 ? hour - 12 : hour} pm. Trust your first pick.`, "Mercury is in your backlog. Expect delays, but good ones.",
      "A game you haven't played in a while misses you.", "Today is a good day to finish something. Or start something. The stars are flexible.",
      "Beware of games with 40-hour tutorials. Embrace games with cats in them."]),
    pk(["Compatibility today: high with co-op, low with patch notes.", "Your rival today: the loading screen. You will win.",
      "Someone will ask what you're playing. Have an answer ready.", "Your save file is safe. Your snacks are not."]),
    `Lucky number: ${1 + Math.floor(rnd() * 99)} · Lucky snack: ${pk(["popcorn", "a cookie", "noodles", "grapes", "toast", "a suspicious amount of chips", "tea"])} · Lucky hour: ${hour > 12 ? hour - 12 : hour} pm`,
  ];
  return {sign, lines, lucky, date: d.toLocaleDateString(undefined, {weekday: "long", month: "long", day: "numeric"})};
}
function renderHoro() {
  const h = horoscope();
  $("#toyBody").innerHTML = `<div class="toyhint">Your gaming horoscope for <b>${esc(h.date)}</b>. 🔮 Scientifically accurate (not really).</div>
    <div class="horo"><div class="hsign">${esc(h.sign)}</div>${h.lines.map(l => `<p>✦ ${esc(l)}</p>`).join("")}
      ${h.lucky ? `<div class="hlucky">🍀 Today's lucky game: <b>${esc(h.lucky.name)}</b> <button class="linkbtn" data-horo-show="${h.lucky.appid}">show me</button>
        <div class="dim">It gets a little boost in the odds today.</div></div>` : ""}</div>
    <div class="actions" style="justify-content:center"><button class="btn" data-horocopy>📋 Copy</button></div>`;
  $("#toyBody").dataset.text = [`🔮 My gaming horoscope (${h.date})`, h.sign, ...h.lines, h.lucky ? `Lucky game: ${h.lucky.name}` : ""].filter(Boolean).join("\n");
  snd(() => arp([784, 988, 1175, 1568], {type: "sine", v: 0.04, d: 0.3, step: 0.12}));
  cnt("horoscopes", 1); savePrefs(); checkTrophies();
}

/* ---------------------------------------------------------- 🎹 meowsic */
const PIANO = [["a", 523.25, "😺"], ["s", 587.33, "😸"], ["d", 659.25, "😹"], ["f", 698.46, "😻"], ["g", 783.99, "😼"], ["h", 880, "😽"], ["j", 987.77, "🙀"], ["k", 1046.5, "😿"]];
let pianoLog = [];
function meowNote(f, at = 0) {
  tone({f: f * 0.8, to: f, d: 0.09, type: "triangle", v: 0.11, vib: 7, at});
  tone({f, to: f * 0.82, d: 0.26, type: "triangle", v: 0.09, vib: 5, at: at + 0.08});
}
function playKey(i) {
  const k = PIANO[i]; if (!k) return;
  if (fxPrefs().sound) meowNote(k[1]);
  pianoLog.push([i, Date.now()]); if (pianoLog.length > 24) pianoLog.shift();
  const el = $(`.pkey[data-key="${i}"]`); if (el) { el.classList.remove("hit"); void el.offsetWidth; el.classList.add("hit"); }
  const n = cnt("notes", 1); if (n % 10 === 0) { savePrefs(); checkTrophies(); }
}
function playTune(seq) {
  if (!fxPrefs().sound) return toast("Sound is off 🔇 (turn it on to hear the meowsic)");
  let t = 0;
  for (const [i, dt] of seq) { const k = PIANO[i]; meowNote(k[1], t); setTimeout(() => { const el = $(`.pkey[data-key="${i}"]`); if (el) { el.classList.remove("hit"); void el.offsetWidth; el.classList.add("hit"); } }, t * 1000); t += dt; }
}
function surpriseTune() {   // a random walk on a pentatonic scale, so it always sounds sort of nice
  const scale = [0, 1, 2, 4, 5, 7], seq = []; let pos = Math.floor(Math.random() * scale.length);
  for (let n = 0; n < 10; n++) { pos = clamp(pos + pickOne([-2, -1, -1, 1, 1, 2]), 0, scale.length - 1); seq.push([scale[pos], pickOne([0.18, 0.18, 0.36])]); }
  seq[seq.length - 1][1] = 0.5; seq.push([0, 0.6]);
  return seq;
}
function renderPiano() {
  $("#toyBody").innerHTML = `<div class="toyhint">Every key is a cat. Click them, or use <b>A S D F G H J K</b>. 🎹</div>
    <div class="piano">${PIANO.map(([key, , face], i) => `<button class="pkey" data-key="${i}" aria-label="Cat key ${key.toUpperCase()}"><span class="pf">${face}</span><span class="pk">${key.toUpperCase()}</span></button>`).join("")}</div>
    <div class="actions" style="justify-content:center"><button class="btn" data-piano="surprise">🎵 Surprise tune</button><button class="btn" data-piano="replay">🔁 Play mine back</button></div>`;
}
function replayMine() {
  if (pianoLog.length < 2) return toast("Play a few notes first :3");
  const seq = pianoLog.map(([i, t], j) => [i, j + 1 < pianoLog.length ? clamp((pianoLog[j + 1][1] - t) / 1000, 0.12, 0.8) : 0.4]);
  playTune(seq);
}

/* ---------------------------------------------------------- 🧾 your gaming receipt */
let receiptMode = "month";
function receiptText(mode) {
  const W = 34, pad = (l, r) => { l = String(l); r = String(r); const room = W - r.length - 1; return (l.length > room ? l.slice(0, room - 1) + "…" : l).padEnd(room) + " " + r; };
  const center = s => " ".repeat(Math.max(0, Math.floor((W - s.length) / 2))) + s, hr = "-".repeat(W), d = new Date();
  const out = [center("THE CAT'S GAME SHOP"), center("~ thank you, come again ~"), hr];
  let items = [], time = 0, sessions = 0;
  if (mode === "month") {
    const from = new Date(d.getFullYear(), d.getMonth(), 1) / 1000, by = new Map();
    for (const e of PREFS.played || []) {
      if (e.t < from || !BYID.has(e.appid)) continue;
      const o = by.get(e.appid) || {n: 0, m: 0}; o.n++; o.m += e.minutes || 0; by.set(e.appid, o);
    }
    items = [...by].map(([id, o]) => ({name: BYID.get(id).name, qty: "x" + o.n, val: o.m ? fmtMin(o.m) : "-", m: o.m, n: o.n})).sort((a, b) => b.n - a.n || b.m - a.m);
    sessions = items.reduce((s, x) => s + x.n, 0); time = items.reduce((s, x) => s + x.m, 0);
    out.push(pad(d.toLocaleDateString(undefined, {month: "short", year: "numeric"}).toUpperCase(), "#" + String(C().picks || 0).padStart(6, "0")), hr);
  } else {
    items = gamesOnly().filter(g => g.playtime > 0).sort((a, b) => b.playtime - a.playtime).slice(0, 10).map(g => ({name: g.name, qty: "", val: fmtHours(g.playtime), m: g.playtime, n: 1}));
    time = gamesOnly().reduce((s, g) => s + g.playtime, 0); sessions = null;
    out.push(pad("ALL TIME (TOP 10)", "#" + String(LIB.length).padStart(6, "0")), hr);
  }
  if (!items.length) out.push(center("nothing on it yet!"), center("go play something :3"));
  for (const x of items.slice(0, 12)) out.push(pad(x.name, `${x.qty ? x.qty + "  " : ""}${x.val}`.trim()));
  if (items.length > 12) out.push(pad(`…and ${items.length - 12} more`, ""));
  out.push(hr);
  if (sessions != null) out.push(pad("SESSIONS", sessions));
  out.push(pad("TIME PLAYED", time ? fmtMin(time) : "-"), pad("CAT TAX", "1 nap"), pad("REROLLS", `${C().rerolls || 0} (free)`), pad("PETS GIVEN", C().pets || 0), hr);
  out.push(pad("TOTAL", time ? fmtMin(time) + " of fun" : "priceless"), hr);
  const rnd = seeded("receipt" + ymd(d)), bars = "▌▐█▍▎▕▏";
  out.push(center(Array.from({length: 26}, () => bars[Math.floor(rnd() * bars.length)]).join("")), center("NO REFUNDS ON FUN"), center(`Cashier: ${catName()}`.slice(0, W)));
  return out.join("\n");
}
function renderReceipt(mode) {
  if (mode) receiptMode = mode;
  const text = receiptText(receiptMode);
  $("#toyBody").innerHTML = `<div class="toyhint">Your gaming receipt. Please keep it for your records. 🧾</div>
    <div class="seg small" style="align-self:center"><button data-receipt="month" class="${receiptMode === "month" ? "on" : ""}">This month</button><button data-receipt="all" class="${receiptMode === "all" ? "on" : ""}">All time</button></div>
    <pre class="receipt">${esc(text)}</pre>
    <div class="actions" style="justify-content:center"><button class="btn" data-receiptcopy>📋 Copy</button></div>`;
  $("#toyBody").dataset.text = text;
  snd(() => { for (let i = 0; i < 6; i++) noise({d: 0.03, v: 0.08, hp: 3000, at: i * 0.05}); });
  cnt("receipts", 1); savePrefs(); checkTrophies();
}

const TOY_RENDER = {care: renderCare, letters: () => renderLetters(), scramble: () => renderScramble(), hilo: () => renderHilo(), horo: renderHoro, piano: renderPiano, receipt: () => renderReceipt()};
const _renderToyS = renderToy;
renderToy = function () {
  if (!TOY_RENDER[toyNow]) return _renderToyS();
  $("#toySeg").innerHTML = Object.entries(TOYS).map(([k, t]) => `<button data-toy="${k}" class="${k === toyNow ? "on" : ""}">${t.ic} ${t.name}</button>`).join("");
  TOY_RENDER[toyNow]();
};

/* ================================================================ 🎁 YOUR YEAR IN PAWS */
function yearData(y) {
  const from = new Date(y, 0, 1) / 1000, to = new Date(y + 1, 0, 1) / 1000;
  const plays = (PREFS.played || []).filter(e => e.t >= from && e.t < to && BYID.has(e.appid));
  const by = new Map(), months = new Array(12).fill(0), days = new Set(), tagN = new Map();
  let longest = null, fresh = 0;
  for (const e of plays) {
    const o = by.get(e.appid) || {n: 0, m: 0}; o.n++; o.m += e.minutes || 0; by.set(e.appid, o);
    const d = new Date(e.t * 1000); months[d.getMonth()]++; days.add(ymd(d));
    if (e.minutes && (!longest || e.minutes > longest.minutes)) longest = e;
    if (e.hours === 0) fresh++;
    for (const t of specificTags(BYID.get(e.appid)).slice(0, 4)) tagN.set(t, (tagN.get(t) || 0) + 1);
  }
  const top = [...by].sort((a, b) => b[1].n - a[1].n || b[1].m - a[1].m)[0];
  const mi = months.indexOf(Math.max(...months));
  return {y, plays: plays.length, games: by.size, days: days.size, top: top && {g: BYID.get(top[0]), ...top[1]},
    tags: [...tagN].sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]), longest, fresh,
    month: plays.length ? new Date(y, mi, 1).toLocaleDateString(undefined, {month: "long"}) : null, monthN: months[mi] || 0,
    minutes: plays.reduce((s, e) => s + (e.minutes || 0), 0)};
}
function recapSlides() {
  const now = new Date(), y = now.getMonth() === 0 && now.getDate() <= 15 ? now.getFullYear() - 1 : now.getFullYear();
  const D = yearData(y), c = C(), cs = typeof calibSummary === "function" ? calibSummary() : null, P = pantry(), name = catName();
  const S = [{ic: "🎁", big: `${y}, in paws`, sub: `${name} made you a little recap. Ready? Click to go on.`}];
  if (D.plays < 3) S.push({ic: "🌱", big: "Just getting started", sub: "Not many plays logged this year yet. Play a few games and this recap fills itself in!"});
  else {
    S.push({ic: "🎮", big: `${D.plays} play sessions`, sub: `across ${D.days} day${D.days === 1 ? "" : "s"} and ${D.games} different game${D.games === 1 ? "" : "s"}${D.minutes ? `, about ${fmtMin(D.minutes)} that the app timed` : ""}`});
    if (D.top) S.push({ic: "👑", big: D.top.g.name, sub: `your game of the year: ${D.top.n} session${D.top.n === 1 ? "" : "s"}${D.top.m ? `, ${fmtMin(D.top.m)}` : ""}`, g: D.top.g});
    if (D.tags.length) S.push({ic: "🏷️", big: D.tags.join(" · "), sub: "the kinds of games you kept coming back to"});
    if (D.longest) S.push({ic: "⏱️", big: fmtMin(D.longest.minutes), sub: `your longest session, in ${BYID.get(D.longest.appid).name}. Hope you stretched after.`});
    if (D.month) S.push({ic: "📅", big: D.month, sub: `your busiest month: ${D.monthN} session${D.monthN === 1 ? "" : "s"}`});
    if (D.fresh) S.push({ic: "🌟", big: `${D.fresh} brand new game${D.fresh === 1 ? "" : "s"}`, sub: "you finally gave a chance to"});
  }
  if (c.picks) S.push({ic: "🎲", big: `${c.picks} pick${c.picks === 1 ? "" : "s"}`, sub: `you asked ${name} for help ${c.picks} time${c.picks === 1 ? "" : "s"}${c.rerolls ? ` and said "nah, another" ${c.rerolls} time${c.rerolls === 1 ? "" : "s"}` : ""}${c.maxRerollStreak >= 5 ? `. Record: ${c.maxRerollStreak} in a row 😅` : ""}`});
  if (cs) S.push({ic: "🎯", big: `Top ${cs.top}%`, sub: `where your games landed in the cat's odds, on average. It's learning you!`});
  const bits = [c.pets && `${c.pets} pet${c.pets === 1 ? "" : "s"}`, Object.keys(PREFS.trophies || {}).length && `${Object.keys(PREFS.trophies || {}).length} trophies`,
    P.critters.length && `${P.critters.length} critter${P.critters.length === 1 ? "" : "s"}`, P.total && `${P.total} snack${P.total === 1 ? "" : "s"}`].filter(Boolean);
  if (bits.length) S.push({ic: "🐱", big: bits.slice(0, 2).join(", "), sub: bits.length > 2 ? `and ${bits.slice(2).join(", ")}. ${name} had a great year with you.` : `${name} had a great year with you.`});
  S.push({ic: "🎉", big: `Here's to ${y + 1}!`, sub: "More games, more naps, fewer rerolls (maybe).", end: true});
  return S;
}
let RCP = null;
function openRecap() {
  RCP = {i: 0, s: recapSlides()};
  const d = $("#recapDlg"); renderRecap(); if (!d.open) d.showModal();
  d.focus();   // keys go to the dialog, not to a button that re-renders
  snd(() => sfx("mode"));
}
function renderRecap() {
  const {i, s} = RCP, x = s[i], hues = ["pink", "mauve", "lavender", "sapphire", "teal", "green", "peach", "maroon", "flamingo", "sky"];
  $("#recapBody").innerHTML = `<div class="rcp" style="--h:var(--ctp-${hues[i % hues.length]})">
    <div class="rcp-dots">${s.map((_, j) => `<i class="${j < i ? "done" : j === i ? "now" : ""}"></i>`).join("")}</div>
    <div class="rcp-slide" data-rcp="next"><div class="rcp-ic">${x.ic}</div><div class="rcp-big">${esc(x.big)}</div><div class="rcp-sub">${esc(x.sub)}</div>
      ${x.g ? `<div class="rcp-thumb">${thumb(x.g)}</div>` : ""}</div>
    <div class="rcp-nav"><button class="btn small ghost" data-rcp="prev" ${i ? "" : "disabled"}>←</button>
      ${x.end ? `<button class="btn small" data-rcp="copy">📋 Copy my recap</button><button class="btn small primary" data-rcp="close">Done</button>` : `<span class="dim">click, → or Space</span>`}
      <button class="btn small ghost" data-rcp="next" ${x.end ? "disabled" : ""}>→</button></div></div>`;
  if (x.end && !RCP.done) { RCP.done = true; cnt("recaps", 1); savePrefs(); checkTrophies(); if (!reducedMotion()) confetti(90); snd(() => sfx("trophy")); }
  else snd(() => tone({f: 660 + i * 40, d: 0.08, type: "sine", v: 0.05}));
}
function recapStep(k) {
  if (!RCP) return;
  if (k === "next" && RCP.i < RCP.s.length - 1) { RCP.i++; renderRecap(); }
  else if (k === "prev" && RCP.i > 0) { RCP.i--; renderRecap(); }
  else if (k === "close") $("#recapDlg").close();
  else if (k === "copy") copyText(RCP.s.filter(x => !x.end).map(x => `${x.ic} ${x.big}: ${x.sub}`).join("\n") + `\n🎉 made with ${catName()} the cat`, "Copied your recap! :3");
}
on("banners", () => {
  const d = new Date(), m = d.getMonth(), yk = String(m === 0 ? d.getFullYear() - 1 : d.getFullYear());
  if (!(m === 11 || (m === 0 && d.getDate() <= 15)) || PREFS.recapHidden === yk) return "";
  return `<div class="banner info"><span class="gi">🎁</span><span><b>Your ${yk} in paws is ready!</b> ${esc(catName())} made you a little recap.</span><span class="spacer"></span>
    <button class="btn small primary" data-recap="open">🎁 Open it</button><button class="linkbtn" data-recap="hide" title="Hide">✕</button></div>`;
});

/* ================================================================ 🐈 ZOOMIES
   Every few minutes (cute, silly and chaos mode) the cat sprints across the
   bottom of the window. Catch it for treats.                              */
let zoomT = 0;
function scheduleZoomies() { clearTimeout(zoomT); zoomT = setTimeout(() => { zoomies(); scheduleZoomies(); }, (240 + Math.random() * 360) * 1000); }
function zoomies(force) {
  if ($(".zoomcat")) return;
  if (!force && (catPrefs().zoomies === false || !["cute", "silly", "chaos"].includes(fxMode()) || reducedMotion()
    || document.visibilityState !== "visible" || document.querySelector("dialog[open]") || $(".saver"))) return;
  const ltr = Math.random() < 0.5, el = document.createElement("button");
  el.className = "zoomcat " + (ltr ? "ltr" : "rtl"); el.title = "Catch it!"; el.setAttribute("aria-label", "Catch the zooming cat");
  el.style.bottom = (18 + Math.random() * 60) + "px";
  el.innerHTML = `<svg class="cat"><use href="#cat"/></svg>`;
  document.body.appendChild(el); swapCats();
  const prints = setInterval(() => {
    if (!el.isConnected) return clearInterval(prints);
    const r = el.getBoundingClientRect();
    particle("🐾", r.left + r.width / 2, r.bottom - 8, "pawprint", {"--rot": (ltr ? 90 : -90) + "deg"});
  }, 120);
  el.onclick = () => {
    if (el.dataset.caught) return;
    el.dataset.caught = 1; el.classList.add("caught");
    giveTreats(2); const n = cnt("zoomies", 1);
    say(pickOne(["you caught me!! 😹", "zoomies over. nap time.", "i was NOT running from anything", "*pretends that didn't happen*"]), 2600, true);
    snd(() => { meow(); }); if (!reducedMotion()) burst(el, ["🐾", "💨", "✨"], 10);
    if (n % 2 === 0) setTimeout(() => dropSticker(0.35, "it fell out of the zoomies"), 500);
    savePrefs(); checkTrophies();
    setTimeout(() => el.remove(), 700);
  };
  snd(() => { for (let i = 0; i < 8; i++) tone({f: 300 + (i % 2) * 80, d: 0.03, type: "triangle", v: 0.04, at: i * 0.11}); });
  setTimeout(() => { el.remove(); clearInterval(prints); }, 3300);
}

/* ================================================================ 🎂 GAME BIRTHDAYS */
function bdayOf(g) {
  if (g._bdk !== g.release_date) {
    g._bdk = g.release_date; g._bd = null;
    const s = g.release_date || "", t = Date.parse(s);
    if (!isNaN(t) && /\b\d{1,2}\b/.test(s) && /[A-Za-z]{3}/.test(s)) g._bd = new Date(t);
  }
  return g._bd;
}
let bdNow = {t: 0, d: new Date()};
const todayD = () => { const t = Date.now(); if (t - bdNow.t > 30000) bdNow = {t, d: new Date(t)}; return bdNow.d; };
function birthdayAge(g, d = todayD()) {
  const b = bdayOf(g); if (!b) return 0;
  return b.getMonth() === d.getMonth() && b.getDate() === d.getDate() && b.getFullYear() < d.getFullYear() ? d.getFullYear() - b.getFullYear() : 0;
}
SCORE_HOOKS.push((g, add) => { const a = birthdayAge(g); if (a) add("mood", 1.4, `🎂 It's its birthday! ${a} today`); });
on("banners", () => {
  const key = ymd(new Date()); if (PREFS.bdayHidden === key) return "";
  const list = gamesOnly().filter(g => birthdayAge(g) && !hidSet.has(g.appid)).sort((a, b) => b.playtime - a.playtime);
  if (!list.length) return "";
  const g = list[0], a = birthdayAge(g);
  return `<div class="banner info bday"><span class="gi">🎂</span><span><b>Happy birthday, ${esc(g.name)}!</b> ${a} year${a === 1 ? "" : "s"} old today${list.length > 1 ? ` <span class="dim">(and ${list.length - 1} more game${list.length === 2 ? "" : "s"} share the day)</span>` : ""}</span>
    <span class="spacer"></span><button class="btn small" data-bday="party" data-id="${g.appid}">🎉 Celebrate</button><button class="btn small good" data-bday="show" data-id="${g.appid}">Show</button><button class="linkbtn" data-bday="hide" title="Hide for today">✕</button></div>`;
});
function celebrateBday(g) {
  if (!reducedMotion()) { confetti(110); emojiRain(16); }
  snd(() => arp([392, 523, 659, 784, 659, 784, 1047], {type: "triangle", v: 0.07, d: 0.22, step: 0.13}));
  say(`happy birthday, ${g.name}!! 🎂🎉`, 3600, true);
  cnt("bdays", 1); savePrefs(); checkTrophies();
}

/* ================================================================ 🧠 CAT IQ (how much the cat has learned about you) */
const IQ_TIERS = [[0, "smol brain", "🫘"], [100, "learning fast", "🌱"], [120, "big brain", "🧠"], [140, "huge brain", "🤯"], [160, "cosmic brain", "🌌"]];
function catIQ() {
  const c = C(), votes = voteCount(), plays = (PREFS.played || []).filter(e => !e.backfill).length;
  const duels = Object.values(PREFS.elo || {}).reduce((s, e) => s + e.w + e.l, 0) / 2;
  const pts = votes * 2 + plays * 3 + duels + Object.keys(PREFS.enjoy || {}).length * 2 + ((PREFS.autotune || {}).n || 0)
    + ((PREFS.calib || {}).n || 0) * 2 + (c.reasons || 0) * 2 + (c.rerolls || 0) * 0.5 + (PREFS.favorites || []).length;
  const iq = Math.round(80 + 7 * Math.log2(1 + pts / 4));
  let tier = IQ_TIERS[0], next = null;
  for (const t of IQ_TIERS) if (iq >= t[0]) tier = t; else { next = t; break; }
  return {iq, pts: Math.round(pts), tier, next};
}
function iqHTML() {
  const q = catIQ(), lo = q.tier[0] || 80, hi = q.next ? q.next[0] : q.iq;
  return `<div class="tsec iqbox"><h3>${q.tier[2]} Cat IQ: ${q.iq} <span class="dim">· ${q.tier[1]}</span></h3>
    <div class="iqbar"><i style="width:${q.next ? clamp((q.iq - lo) / (hi - lo) * 100, 2, 100) : 100}%"></i></div>
    <div class="hint">${esc(catName())} learned from ${q.pts.toLocaleString()} thing${q.pts === 1 ? "" : "s"} you did: votes, plays, matchups, ratings, reroll reasons…${q.next ? ` Next up: <b>${q.next[1]}</b> at ${q.next[0]}.` : " It can't get any smarter. Probably."}</div></div>`;
}
const _learnedHTMLS = learnedHTML;
learnedHTML = function () { return iqHTML() + _learnedHTMLS(); };
let iqT = 0;
function checkIQ() {
  clearTimeout(iqT);
  iqT = setTimeout(() => {
    const P = pantry(), q = catIQ(), step = Math.floor(q.iq / 10) * 10;
    if (!P.iq) { P.iq = step; savePrefs(); return; }
    if (step > P.iq) { P.iq = step; savePrefs(); say(`my brain grew! 🧠 IQ ${q.iq} now`, 3200); checkTrophies(); }
  }, 1500);
}
for (const ev of ["logged", "duel", "vote", "rerollReason", "fav"]) on(ev, checkIQ);

/* ================================================================ 💧 WATER BREAKS + notes for the tray */
const TRAY_INBOX = [];
// you're looking at the app: the cat says it (or a toast). You're not (a game has focus,
// or the window is in the tray): it waits in an inbox the tray icon checks every 30 s.
function notifyAnywhere(title, msg, bubble) {
  if (document.visibilityState === "visible" && document.hasFocus()) { if (bubble) say(bubble, 4600, true); else toast(msg); return; }
  TRAY_INBOX.push({title, text: msg});
  if (TRAY_INBOX.length > 5) TRAY_INBOX.shift();
}
const WATER = ["{t} of {game}! Sip some water? 💧", "Stretch break! {t} in. Roll those shoulders 🙆", "Blink a few times, drink some water, back to {game} 💧",
  "The cat insists: water. Now. You've been playing for {t} 💧", "Hydration check! {t} of {game} 🥤"];
function waterTick() {
  const L = PREFS.liveSession; if (!L || catPrefs().water === false) return;
  const mins = (NOW() - L.start) / 60, n = Math.floor(mins / 90);
  if (n < 1 || (L.water || 0) >= n) return;
  L.water = n; cnt("water", 1); savePrefs(); checkTrophies();
  const g = BYID.get(L.appid), msg = pickOne(WATER).replace("{t}", fmtMin(mins)).replace("{game}", g ? g.name : "your game");
  notifyAnywhere(`💧 ${catName()} says`, msg, msg);
}

/* ================================================================ 🫥 SCREENSAVER: a bouncing cat when you're away */
let SAVER = null;
function screensaver(force) {
  if (SAVER || (!force && (catPrefs().saver === false || reducedMotion() || document.visibilityState !== "visible" || document.querySelector("dialog[open]")))) return;
  const el = document.createElement("div");
  el.className = "saver"; el.setAttribute("aria-hidden", "true");
  el.innerHTML = `<div class="sv-clock"></div><div class="sv-bob"><svg class="cat"><use href="#cat"/></svg><span>${esc(catName())}</span></div><div class="sv-hint">zzz… move the mouse to wake me up</div>`;
  document.body.appendChild(el); swapCats();
  const bob = el.querySelector(".sv-bob"), cols = ACCENTS.map(a => `var(--ctp-${a})`);
  const S = SAVER = {el, x: 80 + Math.random() * 300, y: 80 + Math.random() * 200, vx: 2.2, vy: 1.7, c: 0, t0: Date.now(), raf: 0};
  const clock = () => { const c = el.querySelector(".sv-clock"); if (c) c.textContent = new Date().toLocaleTimeString(undefined, {hour: "numeric", minute: "2-digit"}); };
  clock(); S.clockT = setInterval(clock, 10000);
  const step = () => {
    if (SAVER !== S) return;
    const W = innerWidth - bob.offsetWidth, H = innerHeight - bob.offsetHeight;
    S.x += S.vx; S.y += S.vy;
    let hx = false, hy = false;
    if (S.x <= 0 || S.x >= W) { S.vx *= -1; S.x = clamp(S.x, 0, W); hx = true; }
    if (S.y <= 0 || S.y >= H) { S.vy *= -1; S.y = clamp(S.y, 0, H); hy = true; }
    if (hx || hy) { S.c++; bob.style.setProperty("--c", cols[S.c % cols.length]); }
    if (hx && hy) {
      cnt("corners", 1); savePrefs(); checkTrophies();
      el.insertAdjacentHTML("beforeend", `<div class="sv-corner">CORNER! 🎉</div>`); setTimeout(() => el.querySelector(".sv-corner")?.remove(), 2500);
      if (fxPrefs().sound) arp([523, 659, 784, 1047], {type: "triangle", v: 0.05, d: 0.15, step: 0.07});
    }
    bob.style.transform = `translate(${S.x}px, ${S.y}px)`;
    S.raf = requestAnimationFrame(step);
  };
  S.raf = requestAnimationFrame(step);
  cnt("savers", 1);
}
function endSaver() {
  const S = SAVER; if (!S) return;
  SAVER = null; cancelAnimationFrame(S.raf); clearInterval(S.clockT);
  S.el.classList.add("out"); setTimeout(() => S.el.remove(), 300);
}
["mousemove", "keydown", "mousedown", "wheel", "touchstart"].forEach(ev => document.addEventListener(ev, () => { if (SAVER && Date.now() - SAVER.t0 > 400) endSaver(); }, {passive: true, capture: true}));

/* ================================================================ 🎆 NEW YEAR */
let nyYear = new Date().getFullYear(), nyMins = -1;
on("banners", () => {
  const d = new Date(), y = d.getFullYear();
  if (d.getMonth() === 11 && d.getDate() === 31 && d.getHours() >= 18) {
    const mins = Math.ceil((new Date(y + 1, 0, 1) - d) / 60000);
    return `<div class="banner info"><span class="gi">🎆</span><span><b>${mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`} to ${y + 1}!</b> ${esc(catName())} is staying up for it.</span></div>`;
  }
  if (d.getMonth() === 0 && d.getDate() === 1) return `<div class="banner info"><span class="gi">🎉</span><span><b>Happy new year!</b> May your backlog shrink and your loading screens be short. 🐱</span></div>`;
  return "";
});
function newYearTick() {
  const d = new Date();
  if (d.getMonth() === 11 && d.getDate() === 31 && d.getHours() >= 18) {
    const m = Math.ceil((new Date(d.getFullYear() + 1, 0, 1) - d) / 60000); if (m !== nyMins) { nyMins = m; renderBanners(); }
  }
  if (d.getFullYear() !== nyYear) {
    nyYear = d.getFullYear(); renderBanners();
    if (!reducedMotion()) { confetti(160); setTimeout(() => confetti(120), 900); emojiRain(24); }
    snd(() => arp([523, 659, 784, 1047, 1319, 1568], {type: "triangle", v: 0.08, d: 0.3, step: 0.1}));
    say(`HAPPY NEW YEAR!! 🎆 welcome to ${nyYear}!`, 6000, true);
    cnt("newyear", 1); savePrefs(); checkTrophies();
  }
}

/* ================================================================ hats, trophies, stats */
HATS.push(
  {id: "fish",       ic: "🐟", name: "Fish",       need: "Feed the cat 10 treats",           ok: () => pantry().total >= 10},
  {id: "eggshell",   ic: "🥚", name: "Eggshell",   need: "Hatch an egg",                     ok: () => pantry().critters.length >= 1},
  {id: "cupcake",    ic: "🧁", name: "Cupcake",    need: "Celebrate a game's birthday",      ok: () => (C().bdays || 0) >= 1},
  {id: "headphones", ic: "🎧", name: "Headphones", need: "Play 50 notes of meowsic",          ok: () => (C().notes || 0) >= 50},
  {id: "sprout",     ic: "🌱", name: "Sprout",     need: "Get the cat's IQ to 120",           ok: () => catIQ().iq >= 120},
);
TROPHIES.push(
  {id: "snack1",   ic: "🐟", name: "Snack time",           desc: "Feed the cat a treat",                       test: () => pantry().total >= 1},
  {id: "unit",     ic: "🐈", name: "Absolute unit",        desc: "Feed the cat until it's an absolute unit",   test: () => chonk().lvl >= 4},
  {id: "hatch1",   ic: "🐣", name: "Egg-cellent",          desc: "Hatch an egg",                               test: () => pantry().critters.length >= 1},
  {id: "zoo",      ic: "🏡", name: "Zookeeper",            desc: "Hatch 8 critters",                           test: () => pantry().critters.length >= 8},
  {id: "shiny",    ic: "✨", name: "Shiny!",               desc: "Hatch a shiny critter",                      test: () => pantry().critters.some(c => c.shiny)},
  {id: "zoomies",  ic: "💨", name: "Zoomies witness",      desc: "Catch the cat mid-zoomies 3 times",          test: c => (c.zoomies || 0) >= 3},
  {id: "corner",   ic: "📺", name: "Right in the corner",  desc: "See the screensaver cat hit a corner",       test: c => (c.corners || 0) >= 1},
  {id: "words",    ic: "🔤", name: "Word nerd",            desc: "Unscramble 5 game names",                    test: c => (c.scrambles || 0) >= 5},
  {id: "hilo7",    ic: "📈", name: "Know thyself",         desc: "Get a streak of 7 in More or less",          test: c => (c.hlBest || 0) >= 7},
  {id: "penpal",   ic: "💌", name: "Pen pal",              desc: "Write 5 letters to your games",              test: c => (c.letters || 0) >= 5},
  {id: "stars",    ic: "🔮", name: "Written in the stars", desc: "Read your gaming horoscope",                 test: c => (c.horoscopes || 0) >= 1},
  {id: "meowsic",  ic: "🎹", name: "Meowsician",           desc: "Play 50 notes on the meowsic keys",          test: c => (c.notes || 0) >= 50},
  {id: "receipt",  ic: "🧾", name: "Keep the receipt",     desc: "Print your gaming receipt",                  test: c => (c.receipts || 0) >= 1},
  {id: "recap",    ic: "🎁", name: "Year in paws",         desc: "Watch your year recap to the end",           test: c => (c.recaps || 0) >= 1},
  {id: "bday",     ic: "🎂", name: "Party planner",        desc: "Celebrate a game's birthday",                test: c => (c.bdays || 0) >= 1},
  {id: "iq140",    ic: "🤯", name: "Huge brain",           desc: "Get the cat's IQ to 140",                    test: () => catIQ().iq >= 140},
  {id: "speaker",  ic: "🔊", name: "The cat has a voice",  desc: "Let the cat read a pick out loud",           test: c => (c.speaks || 0) >= 1},
  {id: "hydrated", ic: "💧", name: "Hydrated gamer",       desc: "Get a water break reminder from the cat",    test: c => (c.water || 0) >= 1},
);
const _statsTabS = TABS.stats;
TABS.stats = el => {
  _statsTabS(el);
  const P = pantry(), name = catName();
  el.insertAdjacentHTML("afterbegin", `<div class="statsfun">
    <button class="btn" data-recap="open">🎁 Your year in paws</button>
    <button class="btn" data-toyopen="care">🐟 ${esc(name)}: ${chonk().name.toLowerCase()}, ${P.treats} treat${P.treats === 1 ? "" : "s"}</button>
    ${P.critters.length ? `<button class="btn" data-toyopen="care">🏡 ${P.critters.length} critter${P.critters.length === 1 ? "" : "s"}</button>` : ""}
    <button class="btn" data-toyopen="receipt">🧾 Receipt</button></div>`);
};

/* ================================================================ settings, tray, resets, wiring */
const _renderCatSettingsS = renderCatSettings;
renderCatSettings = function () {
  _renderCatSettingsS();
  const p = catPrefs();
  $("#sSpeak").checked = !!p.speak; $("#sZoom").checked = p.zoomies !== false; $("#sSaver").checked = p.saver !== false; $("#sWater").checked = p.water !== false;
  $("#sSpeak").closest("label").hidden = !canSpeak();
};
Object.assign(window.trayApi, {
  feed() { const r = feedCat(true); return {name: catName(), treats: pantry().treats, text: r.text + (r.ok ? `\n🐟 ${r.treats} treat${r.treats === 1 ? "" : "s"} left` : "")}; },
  treats() { return pantry().treats; },
  inbox() { return TRAY_INBOX.splice(0); },
});
on("cleared", what => {
  if (what === "trophies" || what === "everything") {
    delete PREFS.pantry;
    for (const k of ["recapHidden", "bdayHidden"]) delete PREFS[k];
    if (what === "trophies") { renderBuddy(); renderEggDot(); applyChonk(); }
  }
});
on("fxMode", () => { if (!["cute", "silly", "chaos"].includes(fxMode())) $(".zoomcat")?.remove(); });

(() => {
  $("#sSpin").insertAdjacentHTML("beforeend", `<button data-v="swat">🐾 Swat</button>`);
  $("#catField .row").insertAdjacentHTML("afterend", `<div class="row" style="gap:14px;flex-wrap:wrap;margin-top:10px">
    <label class="toggle" style="flex:none"><input type="checkbox" id="sSpeak"><span class="sw"></span>🔊 Read picks out loud</label>
    <label class="toggle" style="flex:none"><input type="checkbox" id="sZoom"><span class="sw"></span>💨 Zoomies</label>
    <label class="toggle" style="flex:none"><input type="checkbox" id="sSaver"><span class="sw"></span>🫥 Screensaver when idle</label>
    <label class="toggle" style="flex:none"><input type="checkbox" id="sWater"><span class="sw"></span>💧 Water breaks in long sessions</label></div>`);
  const ks = [...document.querySelectorAll(".keys .kbd2")].find(k => k.textContent === "Y");
  if (ks && ks.nextElementSibling) ks.nextElementSibling.textContent = "Toy box: cat care, mini-games, letters, meowsic & more";
  $("#toyDlg").style.width = "min(720px,94vw)";
  document.body.insertAdjacentHTML("beforeend", `<dialog id="recapDlg" class="recap-dlg" aria-label="Your year in paws" tabindex="-1">
    <button class="icon-btn rcp-x" data-dlg-close aria-label="Close">✕</button><div id="recapBody"></div></dialog>`);
})();

on("init", () => {
  pantry(); applyChonk(); renderBuddy(); renderEggDot(); scheduleZoomies(); checkIQ();
  $("#buddy")?.addEventListener("click", e => { e.stopPropagation(); pokeBuddy(); });
  $("#sSpeak").onchange = e => { catPrefs().speak = e.target.checked; savePrefs(); if (e.target.checked && current) speakPick(current); else if (e.target.checked) toast("🔊 The cat will read your next pick out loud"); };
  $("#sZoom").onchange = e => { catPrefs().zoomies = e.target.checked; savePrefs(); if (e.target.checked) setTimeout(() => zoomies(true), 300); else $(".zoomcat")?.remove(); };
  $("#sSaver").onchange = e => { catPrefs().saver = e.target.checked; savePrefs(); };
  $("#sWater").onchange = e => { catPrefs().water = e.target.checked; savePrefs(); };
  document.addEventListener("click", e => {
    const t = e.target;
    if (t.closest("[data-care='feed']")) feedCat();
    if (t.closest("[data-care='hatch']")) doHatch();
    const bd = t.closest("[data-buddy]");
    if (bd) { pantry().buddy = +bd.dataset.buddy; savePrefs(); renderBuddy(); renderCare(); pokeBuddy(); }
    else { const cr = t.closest(".critter"); if (cr) { cr.classList.remove("hop"); void cr.offsetWidth; cr.classList.add("hop"); snd(() => tone({f: 1500 + Math.random() * 600, to: 2100, d: 0.07, type: "sine", v: 0.07})); } }
    const lt = t.closest("[data-letter]"); if (lt) renderLetters(lt.dataset.letter);
    if (t.closest("[data-lettercopy]") && letterCur && letterCur.g) copyText(letterCur.lines.join("\n"), "Copied! Send it (or don't) 💌");
    const sc = t.closest("[data-scr]");
    if (sc) {
      const k = sc.dataset.scr;
      if (k === "go") guessScramble();
      else if (k === "hint" && SCR) { SCR.hints++; renderScramble(); }
      else if (k === "give" && SCR) { SCR.done = true; SCR.streak = 0; SCR.msg = `It was ${SCR.g.name}!`; renderScramble(); }
      else if (k === "next") { SCR.msg = ""; renderScramble(true); }
      else if (k === "show" && SCR) { const g = SCR.g; $("#toyDlg").close(); show(g); $("#main").scrollTo({top: 0, behavior: "smooth"}); }
    }
    const hl = t.closest("[data-hilo]");
    if (hl) { const k = hl.dataset.hilo; if (k === "again") renderHilo(true); else hiloAnswer(k === "more"); }
    const hs = t.closest("[data-horo-show]");
    if (hs) { const g = BYID.get(+hs.dataset.horoShow); if (g) { $("#toyDlg").close(); show(g); $("#main").scrollTo({top: 0, behavior: "smooth"}); } }
    if (t.closest("[data-horocopy]")) copyText($("#toyBody").dataset.text, "Copied your horoscope! 🔮");
    const pk = t.closest(".pkey"); if (pk) playKey(+pk.dataset.key);
    const pb = t.closest("[data-piano]");
    if (pb) { if (pb.dataset.piano === "surprise") playTune(surpriseTune()); else replayMine(); }
    const rc = t.closest("[data-receipt]"); if (rc) renderReceipt(rc.dataset.receipt);
    if (t.closest("[data-receiptcopy]")) copyText($("#toyBody").dataset.text, "Copied your receipt 🧾");
    const rp = t.closest("[data-recap]");
    if (rp) { if (rp.dataset.recap === "hide") { const d = new Date(); PREFS.recapHidden = String(d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear()); savePrefs(); renderBanners(); } else openRecap(); }
    const rs = t.closest("[data-rcp]"); if (rs && !rs.disabled) recapStep(rs.dataset.rcp);
    const to = t.closest("[data-toyopen]"); if (to) openToybox(to.dataset.toyopen);
    const b = t.closest("[data-bday]");
    if (b) {
      const g = BYID.get(+b.dataset.id);
      if (b.dataset.bday === "hide") { PREFS.bdayHidden = ymd(new Date()); savePrefs(); renderBanners(); }
      else if (b.dataset.bday === "party" && g) celebrateBday(g);
      else if (b.dataset.bday === "show" && g) { show(g); $("#main").scrollTo({top: 0, behavior: "smooth"}); }
    }
  });
  document.addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ($("#recapDlg").open) {
      if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); e.stopPropagation(); if (!e.repeat) recapStep("next"); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); e.stopPropagation(); recapStep("prev"); }
      return;
    }
    if (!$("#toyDlg").open) return;
    if (toyNow === "scramble" && e.key === "Enter" && e.target.id === "scrIn") { e.preventDefault(); guessScramble(); }
    if (toyNow === "piano" && !e.target.matches("input, textarea") && !e.repeat) {
      const i = PIANO.findIndex(k => k[0] === e.key.toLowerCase()); if (i >= 0) { e.preventDefault(); playKey(i); }
    }
  }, true);
  $("#recapDlg").addEventListener("click", e => { if (e.target.id === "recapDlg") $("#recapDlg").close(); });
  setInterval(() => { if (!SAVER && Date.now() - lastActive > 6 * 60000) screensaver(); }, 15000);
  setInterval(waterTick, 60000);
  setInterval(newYearTick, 20000);
});
