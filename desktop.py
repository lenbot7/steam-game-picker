"""
Steam Game Picker — desktop launcher.

Opens the picker in its own native window (Edge WebView2 on Windows, WebKit on
macOS/Linux) instead of a browser tab. This is the entry point PyInstaller turns
into SteamGamePicker.exe.
"""
import os
import sys
import traceback
import webbrowser
from pathlib import Path

import server


def log_path():
    d = server.user_data_dir()
    d.mkdir(parents=True, exist_ok=True)
    return d / "error.log"


def show_error(msg):
    if sys.platform.startswith("win"):
        import ctypes
        ctypes.windll.user32.MessageBoxW(None, msg, "Steam Game Picker", 0x10)
    else:
        print(msg, file=sys.stderr)


# Catppuccin "base" colors, so the window opens in the right theme without a flash
BASE = {"latte": "#eff1f5", "frappe": "#303446", "macchiato": "#24273a", "mocha": "#1e1e2e"}


def windows_prefers_dark():
    if not sys.platform.startswith("win"):
        return False
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER,
                            r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize") as k:
            return winreg.QueryValueEx(k, "AppsUseLightTheme")[0] == 0
    except OSError:
        return False


def window_color():
    theme = (server.APP.prefs or {}).get("theme") or {}
    mode = theme.get("mode", "light")
    dark = mode == "dark" or (mode == "system" and windows_prefers_dark())
    return BASE.get(theme.get("dark", "mocha"), BASE["mocha"]) if dark else BASE["latte"]


def already_running(port=8765):
    """If the app is already open (say, in the tray), ask it to show its window."""
    import json
    import urllib.request
    try:
        req = urllib.request.Request("http://127.0.0.1:%d/api/show" % port, data=b"{}", method="POST",
                                     headers={"X-Picker": "1", "Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=1.5) as r:
            d = json.loads(r.read())
            return d.get("app") == "steam-game-picker" and d.get("ok")
    except Exception:
        return False


def main():
    demo = "--demo" in sys.argv
    start_hidden = "--tray" in sys.argv   # started with Windows: wait quietly in the tray
    if already_running():
        return
    srv, url = server.start_server(demo=demo, port=8765)
    try:
        import webview  # pywebview
    except ImportError:
        # No native window available: fall back to the default browser.
        webbrowser.open(url)
        print("Running at %s (Ctrl+C to quit)" % url)
        try:
            import time
            while True:
                time.sleep(3600)
        except KeyboardInterrupt:
            pass
        return

    window = webview.create_window(
        "Steam Game Picker", url,
        width=1440, height=900, min_size=(980, 640),
        background_color=window_color(), text_select=False, hidden=start_hidden,
        maximized=True,   # opens like you pressed the □ button
    )
    import tray
    t = tray.attach(window, start_hidden=start_hidden)
    if t:
        server.SHOW_HOOK = t.show_window
        window.events.loaded += t.on_loaded
    # Keep the window's browser storage alongside the app's other data.
    storage = str(server.user_data_dir() / "webview")
    webview.start(private_mode=False, storage_path=storage)
    server.APP.save_meta()
    srv.shutdown()
    os._exit(0)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        tb = traceback.format_exc()
        try:
            log_path().write_text(tb, encoding="utf-8")
        except OSError:
            pass
        show_error("Steam Game Picker hit an error and has to close.\n\n" + tb[-1500:])
        sys.exit(1)
