#!/usr/bin/env python3
"""
Steam Game Picker — a small local web app that picks a game for you from your
Steam library (everything you own, or just what's installed), with filters for
tags, genres, type, hours played, reviews, length and more.

Runs entirely on your computer. Python 3.8+ standard library only.

    python server.py            # start and open the browser
    python server.py --demo     # try it with a made-up library
"""
import argparse
import json
import os
import random
import re
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
import xml.etree.ElementTree as ET
from html import unescape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent
FROZEN = getattr(sys, "frozen", False)
# Bundled files live in PyInstaller's unpack dir when packaged as an .exe
STATIC_DIR = Path(getattr(sys, "_MEIPASS", APP_DIR)) / "static"


def user_data_dir():
    """Where settings/caches go: next to the script when run from source,
    %APPDATA%/SteamGamePicker (or ~/.config/...) when packaged."""
    if not FROZEN and os.access(APP_DIR, os.W_OK):
        return APP_DIR
    if sys.platform.startswith("win"):
        base = Path(os.environ.get("APPDATA") or Path.home() / "AppData" / "Roaming")
    elif sys.platform == "darwin":
        base = Path.home() / "Library" / "Application Support"
    else:
        base = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config")
    return base / "SteamGamePicker"
UA = "steam-game-picker/1.0"
STEAMID64_BASE = 76561197960265728
OWNED_MAX_AGE = 6 * 3600          # re-fetch owned games list after 6 hours
META_MAX_AGE = 90 * 86400         # refresh tags/details after 90 days
META_RETRY_AFTER_ERROR = 86400    # retry a failed lookup after a day

TOOL_NAME_RE = re.compile(
    r"(proton\b|steam linux runtime|steamworks common|redistributable|steamvr\b|"
    r"dedicated server|\bsdk\b|benchmark|steam audio|wallpaper engine)", re.I)
MUSIC_NAME_RE = re.compile(r"(soundtrack|\bost\b|original score)", re.I)


# --------------------------------------------------------------------------- utils

def read_text(path):
    return Path(path).read_text(encoding="utf-8", errors="replace")


def load_json(path, default):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def save_json(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, path)


def to_int(v, default=0):
    try:
        return int(str(v).strip())
    except (TypeError, ValueError):
        return default


def http_get(url, timeout=25):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "replace")


def http_json(url, timeout=25):
    return json.loads(http_get(url, timeout))


# --------------------------------------------------------------------------- VDF

_VDF_TOKEN = re.compile(r'"((?:[^"\\]|\\.)*)"|([{}])|(//[^\n]*)|([^\s{}"]+)')
_VDF_ESC = {"n": "\n", "t": "\t", "\\": "\\", '"': '"'}


def parse_vdf(text):
    """Parse Valve's text KeyValues format into nested dicts."""
    root = {}
    stack = [root]
    key = None
    for m in _VDF_TOKEN.finditer(text):
        quoted, brace, comment, bare = m.groups()
        if comment is not None:
            continue
        if brace == "{":
            new = {}
            if key is not None:
                stack[-1][key] = new
            stack.append(new)
            key = None
        elif brace == "}":
            if len(stack) > 1:
                stack.pop()
            key = None
        else:
            if bare is not None and bare.startswith("[") and "$" in bare:
                continue  # platform conditionals like [$WIN32]
            val = quoted if quoted is not None else bare
            if quoted is not None:
                val = re.sub(r"\\(.)", lambda e: _VDF_ESC.get(e.group(1), e.group(1)), val)
            if key is None:
                key = val
            else:
                stack[-1][key] = val
                key = None
    return root


def iget(d, *keys):
    """Case-insensitive nested lookup."""
    for k in keys:
        if not isinstance(d, dict):
            return None
        lk = k.lower()
        d = next((v for kk, v in d.items() if kk.lower() == lk), None)
    return d


# --------------------------------------------------------------------------- local Steam files

def find_steam_root(override=None):
    cands = []
    if override:
        cands.append(override)
    if sys.platform.startswith("win"):
        try:
            import winreg
            for hive, sub, name in [
                (winreg.HKEY_CURRENT_USER, r"Software\Valve\Steam", "SteamPath"),
                (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Valve\Steam", "InstallPath"),
                (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Valve\Steam", "InstallPath"),
            ]:
                try:
                    with winreg.OpenKey(hive, sub) as k:
                        cands.append(winreg.QueryValueEx(k, name)[0])
                except OSError:
                    pass
        except ImportError:
            pass
        cands += [r"C:\Program Files (x86)\Steam", r"C:\Program Files\Steam"]
    elif sys.platform == "darwin":
        cands.append("~/Library/Application Support/Steam")
    else:
        cands += [
            "~/.steam/steam",
            "~/.local/share/Steam",
            "~/.steam/root",
            "~/.var/app/com.valvesoftware.Steam/.local/share/Steam",
            "~/snap/steam/common/.local/share/Steam",
        ]
    for c in cands:
        p = Path(os.path.expanduser(str(c)))
        if (p / "steamapps").is_dir():
            return p.resolve()
    return None


def library_paths(root):
    paths = [root]
    f = root / "steamapps" / "libraryfolders.vdf"
    if f.is_file():
        lf = iget(parse_vdf(read_text(f)), "libraryfolders") or {}
        for k, v in lf.items():
            if isinstance(v, dict):
                p = iget(v, "path")
            elif k.isdigit():
                p = v  # old format
            else:
                continue
            if p:
                paths.append(Path(p))
    seen, out = set(), []
    for p in paths:
        try:
            rp = p.resolve()
        except OSError:
            continue
        if rp not in seen and (rp / "steamapps").is_dir():
            seen.add(rp)
            out.append(rp)
    return out


def scan_installed(root):
    out = {}
    for lib in library_paths(root):
        for mf in (lib / "steamapps").glob("appmanifest_*.acf"):
            try:
                st = iget(parse_vdf(read_text(mf)), "AppState") or {}
            except OSError:
                continue
            appid = to_int(iget(st, "appid") or mf.stem.split("_")[-1])
            if not appid:
                continue
            flags = to_int(iget(st, "StateFlags"))
            out[appid] = {
                "name": iget(st, "name") or "App %d" % appid,
                "size": to_int(iget(st, "SizeOnDisk")),
                "library": str(lib),
                "ready": bool(flags & 4) and not (flags & 2),
                "last_played": to_int(iget(st, "LastPlayed")),
            }
    return out


def steam_users(root):
    f = root / "config" / "loginusers.vdf"
    if not f.is_file():
        return []
    users = []
    for sid, info in (iget(parse_vdf(read_text(f)), "users") or {}).items():
        if not isinstance(info, dict) or not sid.isdigit():
            continue
        users.append({
            "steamid": sid,
            "persona": iget(info, "PersonaName") or sid,
            "most_recent": str(iget(info, "MostRecent")) == "1",
            "timestamp": to_int(iget(info, "Timestamp")),
        })
    users.sort(key=lambda u: (not u["most_recent"], -u["timestamp"]))
    return users


def userdata_dir(root, steamid64):
    try:
        return root / "userdata" / str(int(steamid64) - STEAMID64_BASE)
    except (TypeError, ValueError):
        return None


def local_app_stats(root, steamid64):
    """Per-app playtime / last played from the Steam client's localconfig.vdf."""
    ud = userdata_dir(root, steamid64)
    f = ud / "config" / "localconfig.vdf" if ud else None
    if not f or not f.is_file():
        return {}
    data = parse_vdf(read_text(f))
    apps = iget(data, "UserLocalConfigStore", "Software", "Valve", "Steam", "apps") or {}
    out = {}
    for k, v in apps.items():
        if k.isdigit() and isinstance(v, dict):
            out[int(k)] = {
                "playtime": to_int(iget(v, "Playtime")),
                "playtime_2wks": to_int(iget(v, "Playtime2wks")),
                "last_played": to_int(iget(v, "LastPlayed")),
            }
    return out


def running_app():
    """The app Steam says is running right now (0 if none).

    Steam keeps this in RunningAppID: in the registry on Windows, and in
    registry.vdf on Linux and macOS. It's set while a game launched through
    Steam is open, so the picker can notice play sessions by itself."""
    if sys.platform.startswith("win"):
        try:
            import winreg
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Valve\Steam") as k:
                return to_int(winreg.QueryValueEx(k, "RunningAppID")[0])
        except (ImportError, OSError):
            return 0
    cands = ["~/.steam/registry.vdf", "~/.var/app/com.valvesoftware.Steam/.steam/registry.vdf"]
    if sys.platform == "darwin":
        cands.insert(0, "~/Library/Application Support/Steam/registry.vdf")
    for c in cands:
        f = Path(os.path.expanduser(c))
        if f.is_file():
            try:
                data = parse_vdf(read_text(f))
            except Exception:
                return 0
            return to_int(iget(data, "Registry", "HKCU", "Software", "Valve", "Steam", "RunningAppID"))
    return 0


def steam_collections(root, steamid64):
    """User collections (incl. Favorites) from the client's cloud storage file."""
    ud = userdata_dir(root, steamid64)
    f = ud / "config" / "cloudstorage" / "cloud-storage-namespace-1.json" if ud else None
    data = load_json(f, []) if f else []
    cols = []
    for item in data if isinstance(data, list) else []:
        if not (isinstance(item, list) and len(item) == 2 and str(item[0]).startswith("user-collections.")):
            continue
        meta = item[1] if isinstance(item[1], dict) else {}
        if meta.get("is_deleted") or not meta.get("value"):
            continue
        try:
            c = json.loads(meta["value"])
        except ValueError:
            continue
        apps = [a for a in c.get("added", []) if isinstance(a, int)]
        if not apps:
            continue  # dynamic collections store rules, not apps
        cid = c.get("id", "")
        name = c.get("name") or {"favorite": "Favorites", "hidden": "Hidden in Steam"}.get(cid, cid)
        if cid == "hidden":
            name = "Hidden in Steam"
        cols.append({"id": cid, "name": name, "apps": apps})
    return cols


def find_local_image(root, appid):
    if not root:
        return None
    lc = root / "appcache" / "librarycache"
    for n in ("header.jpg", "library_hero.jpg", "capsule_616x353.jpg"):
        for p in (lc / ("%d_%s" % (appid, n)), lc / str(appid) / n):
            if p.is_file():
                return p
        d = lc / str(appid)
        if d.is_dir():
            for p in d.glob("*/" + n):
                return p
    return None


# --------------------------------------------------------------------------- Steam web

def resolve_steamid(text, api_key=None):
    t = (text or "").strip()
    m = re.search(r"(7656119\d{10})", t)
    if m:
        return m.group(1)
    m = re.search(r"steamcommunity\.com/id/([^/?#]+)", t)
    vanity = m.group(1) if m else t.strip("/")
    if not re.fullmatch(r"[A-Za-z0-9_-]{2,64}", vanity or ""):
        raise ValueError("That doesn't look like a Steam ID, custom URL name or profile link.")
    if api_key:
        try:
            r = http_json("https://api.steampowered.com/ISteamUser/ResolveVanityURL/v1/?" +
                          urllib.parse.urlencode({"key": api_key, "vanityurl": vanity}))["response"]
            if r.get("success") == 1:
                return r["steamid"]
        except Exception:
            pass
    try:
        xml = http_get("https://steamcommunity.com/id/%s/?xml=1" % urllib.parse.quote(vanity))
        m = re.search(r"<steamID64>(\d+)</steamID64>", xml)
        if m:
            return m.group(1)
    except Exception:
        pass
    raise ValueError("Couldn't find a Steam profile called '%s'." % vanity)


def fetch_owned_api(api_key, steamid):
    url = "https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?" + urllib.parse.urlencode({
        "key": api_key, "steamid": steamid, "include_appinfo": 1,
        "include_played_free_games": 1, "format": "json"})
    try:
        resp = http_json(url).get("response", {})
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):
            raise RuntimeError("Steam rejected the API key (HTTP %d)." % e.code)
        raise
    games = resp.get("games")
    if games is None:
        raise RuntimeError("Steam returned no games. Set your profile's 'Game details' to Public "
                           "or check the API key and Steam ID.")
    return [{
        "appid": g["appid"],
        "name": g.get("name") or "App %d" % g["appid"],
        "playtime": to_int(g.get("playtime_forever")),
        "playtime_2wks": to_int(g.get("playtime_2weeks")),
        "last_played": to_int(g.get("rtime_last_played")),
    } for g in games if "appid" in g]


def fetch_owned_xml(steamid):
    """Public profile fallback (no API key). Only works if game details are public."""
    xml = http_get("https://steamcommunity.com/profiles/%s/games?tab=all&xml=1" % steamid)
    root = ET.fromstring(xml)
    if root.find("error") is not None:
        raise RuntimeError(root.findtext("error") or "profile is private")
    games = []
    for g in root.iter("game"):
        appid = to_int(g.findtext("appID"))
        if not appid:
            continue
        hours = (g.findtext("hoursOnRecord") or "0").replace(",", "")
        try:
            minutes = int(float(hours) * 60)
        except ValueError:
            minutes = 0
        games.append({"appid": appid, "name": g.findtext("name") or "App %d" % appid,
                      "playtime": minutes, "playtime_2wks": 0, "last_played": 0})
    if not games:
        raise RuntimeError("no games visible on the public profile")
    return games


def fetch_metadata(appid):
    """Store details (type, genres, features, release, description) + SteamSpy tags/reviews."""
    meta = {"fetched": int(time.time())}
    errors = []
    try:
        d = http_json("https://store.steampowered.com/api/appdetails?appids=%d&l=english" % appid)
        e = (d or {}).get(str(appid)) or {}
        if e.get("success") and isinstance(e.get("data"), dict):
            x = e["data"]
            rd = x.get("release_date") or {}
            year = re.search(r"(19|20)\d\d", rd.get("date") or "")
            meta.update({
                "store": True,
                "type": (x.get("type") or "").lower() or None,
                "store_name": x.get("name"),
                "genres": [g.get("description") for g in x.get("genres") or [] if g.get("description")],
                "categories": list(dict.fromkeys(c.get("description") for c in x.get("categories") or []
                                                  if c.get("description"))),
                "release_date": rd.get("date"),
                "release_year": int(year.group(0)) if year else None,
                "coming_soon": bool(rd.get("coming_soon")),
                "header_image": x.get("header_image"),
                "short_description": unescape(re.sub(r"<[^>]+>", "", x.get("short_description") or ""))[:600],
                "developers": x.get("developers") or [],
                "publishers": x.get("publishers") or [],
                "metacritic": (x.get("metacritic") or {}).get("score"),
                "is_free": bool(x.get("is_free")),
                "controller_support": x.get("controller_support"),
                "platforms": [k for k, v in (x.get("platforms") or {}).items() if v],
            })
        else:
            meta["store"] = False
    except urllib.error.HTTPError as e:
        if e.code in (403, 429):
            raise RateLimited()
        errors.append("store: HTTP %d" % e.code)
    except Exception as e:
        errors.append("store: %s" % e)
    try:
        s = http_json("https://steamspy.com/api.php?request=appdetails&appid=%d" % appid)
        tags = s.get("tags")
        if isinstance(tags, dict) and tags:
            meta["tags"] = [t for t, _ in sorted(tags.items(), key=lambda kv: -to_int(kv[1]))][:25]
        pos, neg = to_int(s.get("positive")), to_int(s.get("negative"))
        if pos + neg > 0:
            meta["positive"], meta["negative"] = pos, neg
        if to_int(s.get("median_forever")):
            meta["median_playtime"] = to_int(s.get("median_forever"))
        if not meta.get("genres") and s.get("genre"):
            meta["genres"] = [g.strip() for g in str(s["genre"]).split(",") if g.strip()]
        if not meta.get("store_name") and s.get("name"):
            meta["store_name"] = s["name"]
        if not meta.get("developers") and s.get("developer"):
            meta["developers"] = [s["developer"]]
    except Exception as e:
        errors.append("steamspy: %s" % e)
    if len(errors) == 2:
        meta["error"] = "; ".join(errors)
    return meta


class RateLimited(Exception):
    pass


def guess_type(name, meta):
    t = meta.get("type")
    if t:
        return t
    if TOOL_NAME_RE.search(name or ""):
        return "tool"
    if MUSIC_NAME_RE.search(name or ""):
        return "music"
    if meta.get("tags") or meta.get("positive"):
        return "game"
    return "unknown"


def open_uri(uri):
    if sys.platform.startswith("win"):
        os.startfile(uri)  # noqa
    elif sys.platform == "darwin":
        subprocess.Popen(["open", uri])
    else:
        subprocess.Popen(["xdg-open", uri], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


# --------------------------------------------------------------------------- demo data

def demo_library():
    rnd = random.Random(7)
    a = ["Hollow", "Neon", "Iron", "Starlit", "Crimson", "Quiet", "Feral", "Glass", "Paper", "Sunken",
         "Static", "Velvet", "Ember", "Frozen", "Clockwork", "Orbital", "Wild", "Lucky", "Tiny", "Last"]
    b = ["Harbor", "Circuit", "Kingdom", "Garden", "Frontier", "Lantern", "Signal", "Dungeon", "Orchard",
         "Express", "Colony", "Archive", "Tides", "Forge", "Rally", "Skies", "Odyssey", "Hotel", "Den", "Machine"]
    tags = ["Roguelike", "Open World", "Co-op", "Story Rich", "Puzzle", "Strategy", "Survival", "Cozy",
            "Pixel Graphics", "Metroidvania", "Souls-like", "Deckbuilder", "Racing", "Simulation", "Horror",
            "Platformer", "Sandbox", "RPG", "Turn-Based", "Atmospheric", "Multiplayer", "Indie", "Funny",
            "Exploration", "Building", "Shooter", "Relaxing", "Difficult", "Sci-fi", "Fantasy"]
    genres = ["Action", "Adventure", "RPG", "Strategy", "Simulation", "Indie", "Casual", "Racing", "Sports"]
    cats = ["Single-player", "Online Co-op", "Shared/Split Screen", "Multi-player", "Full controller support",
            "Steam Achievements", "Steam Cloud", "Remote Play Together", "Steam Workshop"]
    now = int(time.time())
    base, meta, used = {}, {}, set()
    while len(base) < 160:
        name = "%s %s" % (rnd.choice(a), rnd.choice(b))
        if rnd.random() < 0.25:
            name += " " + rnd.choice(["II", "Remastered", "Deluxe", "Tactics", "Online", "Zero"])
        if name in used:
            continue
        used.add(name)
        appid = 100000 + len(base) * 10
        r = rnd.random()
        typ = "game" if r < 0.88 else rnd.choice(["application", "demo", "tool"])
        played = rnd.random() > 0.38
        pt = int(rnd.paretovariate(1.1) * 90) if played else 0
        last = now - rnd.randint(0, 900) * 86400 if pt else 0
        installed = rnd.random() < 0.3
        base[appid] = {"appid": appid, "name": name, "owned": True, "installed": installed,
                       "ready": installed, "size": rnd.randint(1, 80) * 1024 ** 3 // 2 if installed else 0,
                       "playtime": pt, "playtime_2wks": rnd.randint(0, 600) if pt and rnd.random() < 0.1 else 0,
                       "last_played": last}
        pos = rnd.randint(20, 90000)
        meta[str(appid)] = {
            "type": typ, "genres": rnd.sample(genres, rnd.randint(1, 3)),
            "categories": rnd.sample(cats, rnd.randint(1, 5)), "tags": rnd.sample(tags, rnd.randint(4, 10)),
            "release_year": rnd.randint(2008, 2026), "positive": pos,
            "negative": int(pos * rnd.uniform(0.02, 0.6)),
            "median_playtime": rnd.choice([90, 200, 400, 700, 1500, 3000, 6000]),
            "metacritic": rnd.choice([None, None, rnd.randint(55, 95)]),
            "developers": ["%s Studio" % rnd.choice(b)],
            "short_description": "A made-up demo game about %s and %s." % (
                rnd.choice(tags).lower(), rnd.choice(b).lower()),
        }
    # release dates come from their own random stream, so the rest of the demo stays the same
    months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    for appid in base:
        m, drnd = meta[str(appid)], random.Random(appid)
        m["release_date"] = "%d %s, %d" % (drnd.randint(1, 28), months[drnd.randrange(12)], m["release_year"])
    # the most played demo game has its birthday today, so the 🎂 banner shows up in the demo
    today = time.localtime()
    star = max(base, key=lambda i: base[i]["playtime"])
    m = meta[str(star)]
    m["release_year"] = min(m["release_year"], today.tm_year - 3)
    m["release_date"] = "%d %s, %d" % (today.tm_mday, months[today.tm_mon - 1], m["release_year"])
    ids = list(base)
    cols = [{"id": "favorite", "name": "Favorites", "apps": rnd.sample(ids, 12)},
            {"id": "uc-1", "name": "Backlog", "apps": rnd.sample(ids, 30)},
            {"id": "uc-2", "name": "Couch co-op", "apps": rnd.sample(ids, 15)}]
    return base, meta, cols


# --------------------------------------------------------------------------- app state

class App:
    def __init__(self, demo=False):
        self.demo = demo
        self.data_dir = user_data_dir() / ("data-demo" if demo else "data")
        self.lock = threading.RLock()
        self.config = load_json(self.data_dir / "config.json", {})
        self.meta = {} if demo else load_json(self.data_dir / "metadata.json", {})
        self.prefs = load_json(self.data_dir / "prefs.json", {})
        self.owned_cache = load_json(self.data_dir / "owned.json", None)
        self.base = {}
        self.collections = []
        self.info = {}
        self.root = None
        self.queue = []
        self.enrich = {"done": 0, "total": 0, "paused_until": 0, "last_error": None}
        self.wake = threading.Event()
        self.meta_dirty = False
        self.demo_run = None   # demo mode pretends a game runs for a bit after "Play"

    # ---- loading
    def reload(self, force_owned=False):
        if self.demo:
            base, meta, cols = demo_library()
            with self.lock:
                self.base, self.meta, self.collections = base, meta, cols
                self.info = {"demo": True, "steam_root": None, "users": [], "steam_id": None,
                             "owned_source": "demo", "owned_error": None, "warnings": []}
            return
        info = {"demo": False, "warnings": []}
        root = find_steam_root(self.config.get("steam_path"))
        self.root = root
        info["steam_root"] = str(root) if root else None
        if not root:
            info["warnings"].append("Couldn't find Steam on this computer. Set the Steam folder in Settings.")
        users = steam_users(root) if root else []
        info["users"] = [{"steamid": u["steamid"], "persona": u["persona"], "most_recent": u["most_recent"]}
                         for u in users]
        sid = self.config.get("steam_id") or (users[0]["steamid"] if users else None)
        info["steam_id"] = sid
        installed = scan_installed(root) if root else {}
        stats = local_app_stats(root, sid) if root and sid else {}
        cols = steam_collections(root, sid) if root and sid else []
        owned, source, err = self.get_owned(sid, force_owned)
        info["owned_source"], info["owned_error"] = source, err
        if owned is None:
            info["warnings"].append(
                "Couldn't load the full list of games you own, so only installed and recently played games "
                "are shown. Add a Steam Web API key in Settings to see everything." +
                (" (%s)" % err if err else ""))

        base = {}
        for g in owned or []:
            base[g["appid"]] = dict(g, owned=True, installed=False, ready=False, size=0)
        for appid, inst in installed.items():
            b = base.setdefault(appid, {"appid": appid, "name": inst["name"], "owned": owned is None,
                                        "playtime": 0, "playtime_2wks": 0, "last_played": 0})
            b.update(installed=True, ready=inst["ready"], size=inst["size"])
            b["last_played"] = max(b.get("last_played", 0), inst["last_played"])
        for appid, st in stats.items():
            b = base.get(appid)
            if b is None:
                if owned is not None or not (st["playtime"] or st["last_played"]):
                    continue
                b = base[appid] = {"appid": appid, "name": None, "owned": True, "installed": False,
                                   "ready": False, "size": 0, "playtime": 0, "playtime_2wks": 0,
                                   "last_played": 0}
            b["playtime"] = max(b["playtime"], st["playtime"])
            b["playtime_2wks"] = max(b["playtime_2wks"], st["playtime_2wks"])
            b["last_played"] = max(b["last_played"], st["last_played"])
        with self.lock:
            self.base, self.collections, self.info = base, cols, info
        self.enqueue()

    def get_owned(self, sid, force):
        key = self.config.get("api_key") or os.environ.get("STEAM_API_KEY")
        c = self.owned_cache
        same = bool(c) and c.get("steamid") == sid
        if same and not force and time.time() - c.get("fetched", 0) < OWNED_MAX_AGE:
            return c["games"], c.get("source", "cache"), None
        if not sid:
            return None, None, "no Steam account found"
        attempts = ([("Steam Web API", lambda: fetch_owned_api(key, sid))] if key else []) + \
                   [("public profile", lambda: fetch_owned_xml(sid))]
        errs = []
        for source, fn in attempts:
            try:
                games = fn()
                self.owned_cache = {"steamid": sid, "fetched": int(time.time()), "source": source, "games": games}
                save_json(self.data_dir / "owned.json", self.owned_cache)
                return games, source, None
            except Exception as e:
                errs.append("%s: %s" % (source, e))
        err = "; ".join(errs)
        if same:
            return c["games"], "saved copy from %s" % time.strftime("%Y-%m-%d", time.localtime(c["fetched"])), err
        return None, None, err

    # ---- metadata enrichment
    def needs_meta(self, appid):
        m = self.meta.get(str(appid))
        if not m:
            return True
        age = time.time() - m.get("fetched", 0)
        return age > (META_RETRY_AFTER_ERROR if m.get("error") else META_MAX_AGE)

    def enqueue(self):
        if self.demo:
            return
        with self.lock:
            todo = [a for a in self.base if self.needs_meta(a)]
            todo.sort(key=lambda a: (not self.base[a].get("installed"), -self.base[a].get("playtime", 0)))
            self.queue = todo
            self.enrich.update(done=0, total=len(todo))
        if todo:
            self.wake.set()

    def enrich_worker(self):
        while True:
            self.wake.wait()
            with self.lock:
                if not self.queue:
                    self.wake.clear()
                    self.save_meta()
                    continue
                appid = self.queue[0]
            t0 = time.time()
            try:
                m = fetch_metadata(appid)
            except RateLimited:
                self.enrich["paused_until"] = time.time() + 120
                self.enrich["last_error"] = "Steam store is rate limiting; pausing for 2 minutes."
                self.save_meta()
                time.sleep(120)
                self.enrich["last_error"] = None
                continue
            with self.lock:
                self.meta[str(appid)] = m
                if self.queue and self.queue[0] == appid:
                    self.queue.pop(0)
                self.enrich["done"] += 1
                self.meta_dirty = True
                if self.enrich["done"] % 15 == 0:
                    self.save_meta()
            time.sleep(max(0.0, 1.6 - (time.time() - t0)))

    def save_meta(self):
        with self.lock:
            if self.meta_dirty and not self.demo:
                save_json(self.data_dir / "metadata.json", self.meta)
                self.meta_dirty = False

    # ---- play sessions
    def running(self):
        if self.demo:
            r = self.demo_run
            if r and time.time() >= r[2]:
                # session over: do what Steam does and bump playtime + last played
                with self.lock:
                    b = self.base.get(r[0])
                    if b:
                        b["playtime"] = b.get("playtime", 0) + max(1, round((r[2] - r[1]) / 60))
                        b["last_played"] = int(r[2])
                self.demo_run = r = None
            appid = r[0] if r else 0
        else:
            appid = running_app()
        name = None
        if appid:
            with self.lock:
                b = self.base.get(appid) or {}
                name = b.get("name") or (self.meta.get(str(appid)) or {}).get("store_name")
        return {"appid": appid, "name": name, "demo": self.demo}

    def rescan(self):
        """Re-read the local Steam files (playtime, installs) without hitting the web."""
        if not self.demo:
            self.reload(force_owned=False)
        return self.status()

    # ---- API payloads
    def status(self):
        with self.lock:
            key = bool(self.config.get("api_key") or os.environ.get("STEAM_API_KEY"))
            return dict(self.info, has_api_key=key, steam_path_override=self.config.get("steam_path"),
                        counts={"total": len(self.base),
                                "installed": sum(1 for b in self.base.values() if b.get("installed"))},
                        enrich={"pending": len(self.queue), "done": self.enrich["done"],
                                "total": self.enrich["total"], "note": self.enrich["last_error"]})

    def library(self):
        with self.lock:
            colmap = {}
            for c in self.collections:
                for a in c["apps"]:
                    colmap.setdefault(a, []).append(c["name"])
            out = []
            for appid, b in self.base.items():
                m = self.meta.get(str(appid), {})
                name = b.get("name") or m.get("store_name") or "App %d" % appid
                pos, neg = m.get("positive", 0), m.get("negative", 0)
                out.append({
                    "appid": appid, "name": name,
                    "owned": b.get("owned"), "installed": b.get("installed", False),
                    "ready": b.get("ready", False), "size": b.get("size", 0),
                    "playtime": b.get("playtime", 0), "playtime_2wks": b.get("playtime_2wks", 0),
                    "last_played": b.get("last_played", 0),
                    "type": guess_type(name, m),
                    "genres": m.get("genres", []), "categories": m.get("categories", []),
                    "tags": m.get("tags", []), "collections": colmap.get(appid, []),
                    "release_year": m.get("release_year"), "release_date": m.get("release_date"),
                    "coming_soon": m.get("coming_soon", False),
                    "short_description": m.get("short_description"),
                    "developers": m.get("developers", []), "metacritic": m.get("metacritic"),
                    "review_pct": round(100 * pos / (pos + neg)) if pos + neg else None,
                    "review_count": pos + neg,
                    "median_playtime": m.get("median_playtime"),
                    "is_free": m.get("is_free"), "controller_support": m.get("controller_support"),
                    "meta": "ok" if m and not m.get("error") else ("pending" if not m else "error"),
                })
            return {"games": out}

    def set_config(self, body):
        cfg = dict(self.config)
        if "steam_path" in body:
            p = (body.get("steam_path") or "").strip()
            if p and not (Path(os.path.expanduser(p)) / "steamapps").is_dir():
                raise ValueError("No 'steamapps' folder in %s — that isn't a Steam folder." % p)
            cfg["steam_path"] = p or None
        if body.get("clear_api_key"):
            cfg.pop("api_key", None)
        elif (body.get("api_key") or "").strip():
            k = body["api_key"].strip()
            if not re.fullmatch(r"[A-Fa-f0-9]{32}", k):
                raise ValueError("A Steam Web API key is 32 letters and numbers (0-9, A-F).")
            cfg["api_key"] = k
        if "steam_id" in body:
            s = (body.get("steam_id") or "").strip()
            cfg["steam_id"] = resolve_steamid(s, cfg.get("api_key")) if s else None
        self.config = {k: v for k, v in cfg.items() if v}
        save_json(self.data_dir / "config.json", self.config)
        self.reload(force_owned=True)


def export_backup(data):
    """Write a backup JSON to the Downloads folder (or the app's data folder) and reveal it."""
    if not isinstance(data, dict):
        raise ValueError("nothing to export")
    folder = Path.home() / "Downloads"
    if not folder.is_dir():
        folder = APP.data_dir
    path = folder / ("steam-game-picker-backup-%s.json" % time.strftime("%Y-%m-%d-%H%M%S"))
    save_json(path, data)
    try:
        if sys.platform.startswith("win"):
            subprocess.Popen(["explorer", "/select,", str(path)])
        elif sys.platform == "darwin":
            subprocess.Popen(["open", "-R", str(path)])
    except OSError:
        pass
    return str(path)


APP = None
STEAM_ACTIONS = {
    "run": "steam://rungameid/%d",
    "install": "steam://install/%d",
    "store": "steam://store/%d",
    "library": "steam://nav/games/details/%d",
    "storeweb": "https://store.steampowered.com/app/%d/",
}


# --------------------------------------------------------------------------- HTTP

class Handler(BaseHTTPRequestHandler):
    server_version = "SteamGamePicker/1.0"

    def log_message(self, fmt, *args):
        if os.environ.get("PICKER_VERBOSE"):
            super().log_message(fmt, *args)

    def host_ok(self):
        host = (self.headers.get("Host") or "").lower()
        host = re.sub(r":\d+$", "", host).strip("[]")
        return host in ("localhost", "127.0.0.1", "::1")

    def send_body(self, body, ctype, code=200, cache="no-store"):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def send_json(self, obj, code=200):
        self.send_body(json.dumps(obj).encode("utf-8"), "application/json; charset=utf-8", code)

    def do_GET(self):
        if not self.host_ok():
            return self.send_error(403)
        path = urllib.parse.urlparse(self.path).path
        try:
            if path in ("/", "/index.html"):
                return self.send_body((STATIC_DIR / "index.html").read_bytes(), "text/html; charset=utf-8")
            m = re.fullmatch(r"/static/([a-z0-9_-]+)\.(css|js)", path)
            if m:
                f = STATIC_DIR / ("%s.%s" % m.groups())
                if f.is_file():
                    ctype = "text/css" if m.group(2) == "css" else "text/javascript"
                    return self.send_body(f.read_bytes(), ctype + "; charset=utf-8")
                return self.send_error(404)
            if path == "/api/status":
                return self.send_json(APP.status())
            if path == "/api/library":
                return self.send_json(APP.library())
            if path == "/api/prefs":
                return self.send_json(APP.prefs)
            if path == "/api/running":
                return self.send_json(APP.running())
            m = re.fullmatch(r"/img/(\d+)", path)
            if m:
                return self.serve_img(int(m.group(1)))
            self.send_error(404)
        except Exception as e:
            self.send_json({"error": str(e)}, 500)

    def serve_img(self, appid):
        if APP.demo:
            return self.send_error(404)
        p = find_local_image(APP.root, appid)
        if p:
            ctype = "image/png" if p.suffix.lower() == ".png" else "image/jpeg"
            return self.send_body(p.read_bytes(), ctype, cache="max-age=86400")
        url = (APP.meta.get(str(appid)) or {}).get("header_image") or \
            "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/%d/header.jpg" % appid
        self.send_response(302)
        self.send_header("Location", url)
        self.send_header("Cache-Control", "max-age=3600")
        self.end_headers()

    def do_POST(self):
        if not self.host_ok() or self.headers.get("X-Picker") != "1":
            return self.send_error(403)
        length = to_int(self.headers.get("Content-Length"))
        if length > 4 * 1024 * 1024:
            return self.send_error(413)
        try:
            body = json.loads(self.rfile.read(length) or b"{}")
            if not isinstance(body, dict):
                raise ValueError("expected a JSON object")
        except ValueError as e:
            return self.send_json({"error": str(e)}, 400)
        path = urllib.parse.urlparse(self.path).path
        try:
            if path == "/api/refresh":
                APP.reload(force_owned=True)
                return self.send_json(APP.status())
            if path == "/api/rescan":
                return self.send_json(APP.rescan())
            if path == "/api/show":   # a second copy of the app asks this one to come forward
                if SHOW_HOOK:
                    SHOW_HOOK()
                return self.send_json({"ok": bool(SHOW_HOOK), "app": "steam-game-picker"})
            if path == "/api/config":
                APP.set_config(body)
                return self.send_json(APP.status())
            if path == "/api/prefs":
                APP.prefs = body
                save_json(APP.data_dir / "prefs.json", body)
                return self.send_json({"ok": True})
            if path == "/api/export":
                return self.send_json({"path": export_backup(body.get("data"))})
            if path == "/api/open":
                appid, action = to_int(body.get("appid")), body.get("action")
                if action == "apikey":
                    webbrowser.open("https://steamcommunity.com/dev/apikey")
                    return self.send_json({"ok": True})
                if not appid or action not in STEAM_ACTIONS:
                    return self.send_json({"error": "bad request"}, 400)
                uri = STEAM_ACTIONS[action] % appid
                if action == "storeweb":
                    webbrowser.open(uri)
                elif not APP.demo:
                    open_uri(uri)
                elif action == "run":
                    secs = max(5, to_int(os.environ.get("PICKER_DEMO_SESSION"), 90))
                    APP.demo_run = (appid, time.time(), time.time() + secs)
                return self.send_json({"ok": True, "demo": APP.demo})
            self.send_error(404)
        except ValueError as e:
            self.send_json({"error": str(e)}, 400)
        except Exception as e:
            self.send_json({"error": str(e)}, 500)


SHOW_HOOK = None   # set by the desktop app: brings its window to the front


def start_server(demo=False, port=8765, quiet=False):
    """Load the library, start the metadata worker and HTTP server (in a thread).
    Returns (server, url)."""
    global APP
    APP = App(demo=demo)
    APP.reload()
    threading.Thread(target=APP.enrich_worker, daemon=True).start()
    srv = None
    for p in list(range(port, port + 20)) + [0]:
        try:
            srv = ThreadingHTTPServer(("127.0.0.1", p), Handler)
            break
        except OSError:
            continue
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, "http://localhost:%d/" % srv.server_address[1]


def main():
    global APP
    ap = argparse.ArgumentParser(description="Steam Game Picker")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--demo", action="store_true", help="use a made-up library (no Steam needed)")
    ap.add_argument("--no-browser", action="store_true", help="don't open the browser automatically")
    args = ap.parse_args()

    APP = App(demo=args.demo)
    print("Reading your Steam library…")
    APP.reload()
    st = APP.status()
    print("  Steam folder: %s" % (st.get("steam_root") or "not found"))
    print("  Games: %d (%d installed)" % (st["counts"]["total"], st["counts"]["installed"]))
    for w in st.get("warnings", []):
        print("  ! " + w)
    threading.Thread(target=APP.enrich_worker, daemon=True).start()

    srv = None
    for port in range(args.port, args.port + 20):
        try:
            srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
            break
        except OSError:
            continue
    if not srv:
        sys.exit("No free port found near %d" % args.port)
    url = "http://localhost:%d/" % srv.server_address[1]
    print("\nGame Picker is running at %s  (Ctrl+C to stop)" % url)
    if not args.no_browser:
        threading.Timer(0.6, webbrowser.open, [url]).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        APP.save_meta()
        print("Bye!")


if __name__ == "__main__":
    main()
