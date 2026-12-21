"""
Steam Game Picker: the icon in the Windows notification area (the "tray",
the little ^ menu next to the clock).

· Left-click the cat to open the picker. Right-click for the menu:
  pick a game without opening the window, play it, a fortune cookie,
  pet or feed the cat, a game-night reminder, start with Windows, quit.
· Notes from the page (an egg ready to hatch, a water break in a long
  session) pop up as Windows notifications while the window is hidden.
· Closing the window keeps the app in the tray (can be turned off).

Needs pystray + Pillow. Without them the app simply runs without a tray icon.
"""
import datetime
import json
import os
import random
import sys
import threading
import time
from pathlib import Path

import server

RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"
RUN_NAME = "Steam Game Picker"
SETTINGS_FILE = "tray.json"
DEFAULTS = {"close_to_tray": True, "told_about_tray": False, "reminder": False, "reminder_at": "20:00", "reminded_on": ""}

GAME_NIGHT = [
    "It's game night! Want the cat to pick something? 🎲",
    "Psst. Controllers out. It's game o'clock 🎮",
    "Game night is here. The hat is ready when you are :3",
    "Reminder from your cat: you deserve a fun evening 🐱",
]


def _settings_path():
    return server.user_data_dir() / SETTINGS_FILE


def load_settings():
    s = dict(DEFAULTS)
    try:
        s.update(json.loads(_settings_path().read_text(encoding="utf-8")))
    except (OSError, ValueError):
        pass
    return s


def save_settings(s):
    try:
        _settings_path().write_text(json.dumps(s, indent=1), encoding="utf-8")
    except OSError:
        pass


# ---------------------------------------------------------------- start with Windows
def autostart_enabled():
    if not sys.platform.startswith("win"):
        return False
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY) as k:
            winreg.QueryValueEx(k, RUN_NAME)
            return True
    except OSError:
        return False


def set_autostart(on):
    if not sys.platform.startswith("win"):
        return
    import winreg
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_SET_VALUE) as k:
        if on:
            exe = sys.executable if getattr(sys, "frozen", False) else '%s" "%s' % (sys.executable, Path(__file__).with_name("desktop.py"))
            winreg.SetValueEx(k, RUN_NAME, 0, winreg.REG_SZ, '"%s" --tray' % exe)
        else:
            try:
                winreg.DeleteValue(k, RUN_NAME)
            except OSError:
                pass


# ---------------------------------------------------------------- the icon
def icon_image():
    from PIL import Image
    base = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
    try:
        return Image.open(base / "assets" / "icon.png").convert("RGBA")
    except OSError:
        return Image.new("RGBA", (64, 64), (245, 194, 231, 255))   # Catppuccin pink, just in case


class Tray:
    """Talks to the page through window.evaluate_js; the page does the picking,
    so the odds, history and learning work exactly as in the window."""

    def __init__(self, window):
        self.window = window
        self.settings = load_settings()
        self.icon = None
        self.last = None          # {"appid", "name"} of the last tray pick
        self.quitting = False
        self.visible = True
        self.cat_name = "the cat"
        self.treats = None         # the cat's treats, shown in the menu
        self.maxed = True          # the window starts maximized
        self.minimized = False

    def on_loaded(self):
        self.cat_name = self.js("catName()", "the cat") or "the cat"
        self.treats = self.js("window.trayApi && trayApi.treats ? trayApi.treats() : null")
        self.refresh()

    # -- page helpers
    def js(self, code, default=None):
        try:
            r = self.window.evaluate_js(code)
            return default if r is None else r
        except Exception:
            return default

    def refresh(self):
        try:
            if self.icon:
                self.icon.update_menu()
        except Exception:
            pass

    def notify(self, text, title="Steam Game Picker"):
        try:
            self.icon.notify(text, title)
        except Exception:
            pass

    # -- window
    def show_window(self, *_):
        self.visible = True
        try:
            self.window.show()
            if self.minimized:
                self.window.restore()
            if self.maxed:
                self.window.maximize()   # come back the size it was (maximized, unless you un-maximized it)
        except Exception:
            pass
        self.js("window.trayApi && trayApi.shown()")

    # remember whether the window is maximized, so showing it from the tray keeps that
    def on_maximized(self):
        self.maxed, self.minimized = True, False

    def on_minimized(self):
        self.minimized = True

    def on_restored(self):
        if not self.minimized:      # un-maximized by you (not just un-minimized)
            self.maxed = False
        self.minimized = False

    def toybox(self, *_):
        self.show_window()
        self.js("openToybox()")

    def on_closing(self):
        """Window's ✕: hide to the tray instead of quitting (unless turned off)."""
        if self.quitting or not self.settings.get("close_to_tray", True):
            return True
        self.visible = False
        threading.Thread(target=self.window.hide, daemon=True).start()
        if not self.settings.get("told_about_tray"):
            self.settings["told_about_tray"] = True
            save_settings(self.settings)
            self.notify("I'm still here in the tray, by the clock 🐱\nRight-click me to pick a game, or Quit to close for real.")
        return False

    def quit(self, *_):
        self.quitting = True
        try:
            self.icon.stop()
        except Exception:
            pass
        try:
            self.window.destroy()
        except Exception:
            pass

    # -- menu actions
    def pick(self, *_):
        r = self.js("trayApi.pick()", {})
        if not isinstance(r, dict) or not r.get("name"):
            self.notify((r or {}).get("text") if isinstance(r, dict) else "The cat couldn't reach the hat. Open the app and try again?")
            return
        self.last = {"appid": r["appid"], "name": r["name"]}
        self.refresh()
        self.notify("%s\n%s · %s" % (r.get("line") or "", r.get("odds", ""), "installed ✓" if r.get("installed") else "not installed"),
                    "🎲 " + r["name"])

    def play_last(self, *_):
        if self.last:
            self.js("trayApi.play(%d)" % int(self.last["appid"]))

    def pick_three(self, *_):
        self.show_window()
        self.js("pick3()")

    def fortune(self, *_):
        r = self.js("trayApi.fortune()", {}) or {}
        self.notify(r.get("text") or "The cookie was empty. Rare! Lucky?", "🥠 Fortune cookie")

    def pet(self, *_):
        r = self.js("trayApi.pet()", {}) or {}
        self.cat_name = r.get("name") or self.cat_name
        self.notify(r.get("text") or "purrrr 💗", "🐱 " + (r.get("name") or "Your cat"))

    def feed(self, *_):
        r = self.js("trayApi.feed()", {}) or {}
        self.cat_name = r.get("name") or self.cat_name
        if isinstance(r.get("treats"), int):
            self.treats = r["treats"]
            self.refresh()
        self.notify(r.get("text") or "nom nom 🐟", "🐟 " + (r.get("name") or "Your cat"))

    def check_page(self):
        """Every 30 s: show notes the page left for us, and keep the treat count fresh."""
        notes = self.js("window.trayApi && trayApi.inbox ? trayApi.inbox() : []", [])
        for n in notes if isinstance(notes, list) else []:
            if isinstance(n, dict) and n.get("text"):
                self.notify(n["text"], n.get("title") or "Steam Game Picker")
                time.sleep(1)
        t = self.js("window.trayApi && trayApi.treats ? trayApi.treats() : null")
        if isinstance(t, int) and t != self.treats:
            self.treats = t
            self.refresh()

    def toggle(self, key):
        def run(*_):
            self.settings[key] = not self.settings.get(key)
            save_settings(self.settings)
            if key == "reminder" and self.settings[key]:
                self.notify("Okay! I'll poke you at %s for game night 🔔" % self.settings.get("reminder_at", "20:00"))
            self.refresh()
        return run

    def set_reminder_time(self, t):
        def run(*_):
            self.settings["reminder_at"] = t
            self.settings["reminder"] = True
            self.settings["reminded_on"] = ""
            save_settings(self.settings)
            self.refresh()
        return run

    def toggle_autostart(self, *_):
        try:
            set_autostart(not autostart_enabled())
        except OSError:
            self.notify("Couldn't change the startup setting, sorry!")
        self.refresh()

    # -- game-night reminder
    def reminder_loop(self):
        while not self.quitting:
            time.sleep(30)
            self.check_page()
            s = self.settings
            if not s.get("reminder"):
                continue
            now = datetime.datetime.now()
            today = now.strftime("%Y-%m-%d")
            try:
                hh, mm = (int(x) for x in s.get("reminder_at", "20:00").split(":"))
            except ValueError:
                hh, mm = 20, 0
            if s.get("reminded_on") != today and (now.hour, now.minute) >= (hh, mm) and now.hour < 23:
                s["reminded_on"] = today
                save_settings(s)
                self.notify(random.choice(GAME_NIGHT) + "\nRight-click me → Pick a game", "🔔 Game night")

    # -- build + run
    def menu(self):
        import pystray
        from pystray import Menu, MenuItem as Item
        times = ["18:00", "19:00", "20:00", "21:00", "22:00"]
        return Menu(
            Item("Open Game Picker", self.show_window, default=True),
            Menu.SEPARATOR,
            Item("🎲 Pick a game for me", self.pick),
            Item(lambda _: "▶ Play %s" % (self.last["name"][:40] if self.last else ""), self.play_last, visible=lambda _: bool(self.last)),
            Item("🎁 Give me 3 choices", self.pick_three),
            Menu.SEPARATOR,
            Item("🧸 Toy box", self.toybox),
            Item("🥠 Fortune cookie", self.fortune),
            Item(lambda _: "🐱 Pet %s" % self.cat_name, self.pet),
            Item(lambda _: "🐟 Feed %s%s" % (self.cat_name, " (%d left)" % self.treats if isinstance(self.treats, int) else ""), self.feed),
            Menu.SEPARATOR,
            Item("🔔 Game-night reminder", Menu(
                Item("Remind me", self.toggle("reminder"), checked=lambda _: bool(self.settings.get("reminder"))),
                Menu.SEPARATOR,
                *[Item(t, self.set_reminder_time(t), radio=True,
                       checked=lambda _, t=t: self.settings.get("reminder_at") == t) for t in times],
            )),
            Item("Close button keeps me in the tray", self.toggle("close_to_tray"), checked=lambda _: bool(self.settings.get("close_to_tray", True))),
            Item("Start with Windows (in the tray)", self.toggle_autostart, checked=lambda _: autostart_enabled(),
                 visible=sys.platform.startswith("win")),
            Menu.SEPARATOR,
            Item("Quit", self.quit),
        )

    def start(self):
        import pystray
        self.icon = pystray.Icon("SteamGamePicker", icon_image(), "Steam Game Picker", menu=self.menu())
        threading.Thread(target=self.icon.run, daemon=True, name="tray").start()
        threading.Thread(target=self.reminder_loop, daemon=True, name="tray-reminder").start()


def attach(window, start_hidden=False):
    """Add the tray icon to a pywebview window. Returns the Tray, or None if
    pystray isn't available (the app then works exactly as before)."""
    try:
        import pystray  # noqa: F401
        import PIL  # noqa: F401
    except ImportError:
        return None
    t = Tray(window)
    t.visible = not start_hidden
    window.events.closing += t.on_closing
    window.events.maximized += t.on_maximized
    window.events.minimized += t.on_minimized
    window.events.restored += t.on_restored
    t.start()
    return t
