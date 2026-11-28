import base64
import datetime
import json
import mimetypes
import os
import shlex
import subprocess
import sys
import threading
import uuid


def _unblock_bundled_dlls():
    if os.name != "nt" or not getattr(sys, "frozen", False):
        return
    base = getattr(sys, "_MEIPASS", os.path.dirname(sys.executable))
    for root, _, files in os.walk(base):
        for name in files:
            if name.lower().endswith((".dll", ".pyd")):
                try:
                    os.remove(os.path.join(root, name) + ":Zone.Identifier")
                except OSError:
                    pass


_unblock_bundled_dlls()

import webview


def get_app_dir():
    if getattr(sys, "frozen", False):
        return os.path.dirname(sys.executable)
    return os.path.dirname(os.path.abspath(__file__))


def get_resource_path(relative_path):
    base = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
    return os.path.join(base, relative_path)


APP_DIR = get_app_dir()
DATA_FILE = os.path.join(APP_DIR, "data.json")
_WINDOW = None

_FD = getattr(webview, "FileDialog", None)
OPEN_DIALOG = getattr(_FD, "OPEN", getattr(webview, "OPEN_DIALOG", 10))
FOLDER_DIALOG = getattr(_FD, "FOLDER", getattr(webview, "FOLDER_DIALOG", 20))


class KytyApi:
    def __init__(self):
        self._logs = []
        self._last_launch_info = None
        self._lock = threading.Lock()
        self._data = self._load_data()

    def _load_data(self):
        if os.path.exists(DATA_FILE):
            try:
                with open(DATA_FILE, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    data.setdefault("builds", [])
                    data.setdefault("games", [])
                    data.setdefault("lang", "en")
                    return data
            except Exception:
                pass
        return {"builds": [], "games": [], "lang": "en"}

    def _save_data(self):
        with open(DATA_FILE, "w", encoding="utf-8") as f:
            json.dump(self._data, f, indent=2, ensure_ascii=False)

    def _cover_to_src(self, cover):
        if not cover:
            return ""
        if cover.startswith(("http://", "https://", "data:")):
            return cover
        if os.path.isfile(cover):
            try:
                mime, _ = mimetypes.guess_type(cover)
                mime = mime or "image/png"
                with open(cover, "rb") as f:
                    encoded = base64.b64encode(f.read()).decode("ascii")
                return f"data:{mime};base64,{encoded}"
            except Exception:
                return ""
        return ""

    def _append_log(self, line):
        ts = datetime.datetime.now().strftime("%H:%M:%S")
        with self._lock:
            self._logs.append(f"[{ts}] {line}")
            if len(self._logs) > 2000:
                self._logs = self._logs[-2000:]

    def get_state(self):
        games_out = []
        for g in self._data["games"]:
            item = dict(g)
            item["cover_src"] = self._cover_to_src(g.get("cover", ""))
            games_out.append(item)
        with self._lock:
            logs_copy = list(self._logs)
        return {
            "lang": self._data.get("lang", "en"),
            "builds": self._data["builds"],
            "games": games_out,
            "logs": logs_copy,
            "last_launch": self._last_launch_info,
        }

    def set_lang(self, lang):
        if lang not in ("en", "tr", "ru"):
            lang = "en"
        self._data["lang"] = lang
        self._save_data()
        return {"ok": True, "lang": lang}

    def pick_exe(self):
        if not _WINDOW:
            return ""
        res = _WINDOW.create_file_dialog(
            OPEN_DIALOG,
            allow_multiple=False,
            file_types=("Executable (*.exe)", "All files (*.*)"),
        )
        return res[0] if res else ""

    def pick_game_file(self):
        if not _WINDOW:
            return ""
        res = _WINDOW.create_file_dialog(
            OPEN_DIALOG,
            allow_multiple=False,
            file_types=("PS5/PS4 Files (*.bin;*.elf;*.pkg;*.lua)", "All files (*.*)"),
        )
        return res[0] if res else ""

    def pick_game_folder(self):
        if not _WINDOW:
            return ""
        res = _WINDOW.create_file_dialog(FOLDER_DIALOG)
        return res[0] if res else ""

    def pick_image(self):
        if not _WINDOW:
            return ""
        res = _WINDOW.create_file_dialog(
            OPEN_DIALOG,
            allow_multiple=False,
            file_types=("Images (*.png;*.jpg;*.jpeg;*.webp)", "All files (*.*)"),
        )
        return res[0] if res else ""

    def save_build(self, payload):
        build_id = payload.get("id") or str(uuid.uuid4())[:8]
        name = (payload.get("name") or "").strip()
        exe_path = (payload.get("exe_path") or "").strip()
        args = (payload.get("args") if payload.get("args") is not None else '--game "{game}"').strip()

        if not name or not exe_path:
            return {"ok": False, "code": "err_build_fields"}

        is_default = bool(payload.get("is_default")) or len(self._data["builds"]) == 0
        if is_default:
            for b in self._data["builds"]:
                b["is_default"] = False

        existing = next((b for b in self._data["builds"] if b["id"] == build_id), None)
        record = {
            "id": build_id,
            "name": name,
            "exe_path": exe_path,
            "args": args,
            "is_default": is_default,
        }

        if existing:
            existing.update(record)
        else:
            self._data["builds"].append(record)

        self._save_data()
        return {"ok": True, "state": self.get_state()}

    def delete_build(self, build_id):
        self._data["builds"] = [b for b in self._data["builds"] if b["id"] != build_id]
        if self._data["builds"] and not any(b["is_default"] for b in self._data["builds"]):
            self._data["builds"][0]["is_default"] = True
        self._save_data()
        return {"ok": True, "state": self.get_state()}

    def set_default_build(self, build_id):
        for b in self._data["builds"]:
            b["is_default"] = b["id"] == build_id
        self._save_data()
        return {"ok": True, "state": self.get_state()}

    def save_game(self, payload):
        game_id = payload.get("id") or str(uuid.uuid4())[:8]
        title = (payload.get("title") or "").strip()
        game_path = (payload.get("game_path") or "").strip()
        if not title:
            return {"ok": False, "code": "err_game_title"}

        existing = next((g for g in self._data["games"] if g["id"] == game_id), None)
        record = {
            "id": game_id,
            "title": title,
            "game_path": game_path,
            "cover": (payload.get("cover") or "").strip(),
            "build_id": payload.get("build_id") or "",
            "status": payload.get("status") or "Untested",
            "notes": (payload.get("notes") or "").strip(),
            "last_played": existing.get("last_played", "") if existing else "",
        }

        if existing:
            existing.update(record)
        else:
            self._data["games"].append(record)

        self._save_data()
        return {"ok": True, "state": self.get_state()}

    def delete_game(self, game_id):
        self._data["games"] = [g for g in self._data["games"] if g["id"] != game_id]
        self._save_data()
        return {"ok": True, "state": self.get_state()}

    def launch_game(self, game_id):
        game = next((g for g in self._data["games"] if g["id"] == game_id), None)
        if not game:
            return {"ok": False, "code": "err_game_missing"}

        build = None
        if game.get("build_id"):
            build = next((b for b in self._data["builds"] if b["id"] == game["build_id"]), None)
        if not build:
            build = next((b for b in self._data["builds"] if b.get("is_default")), None)
        if not build and self._data["builds"]:
            build = self._data["builds"][0]

        if not build:
            return {"ok": False, "code": "err_no_build"}

        exe_path = build["exe_path"]
        if not os.path.isfile(exe_path):
            return {"ok": False, "code": "err_exe_missing", "detail": exe_path}

        cmd = [exe_path]
        args_template = (build.get("args") or "").strip()
        game_path = game.get("game_path", "")

        if args_template:
            if "{game}" in args_template:
                if game_path:
                    formatted = args_template.replace("{game}", game_path)
                    cmd.extend(shlex.split(formatted, posix=False))
            else:
                cmd.extend(shlex.split(args_template, posix=False))

        cmd = [c.strip('"') for c in cmd]

        game["last_played"] = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
        self._save_data()

        self._last_launch_info = {
            "game": game["title"],
            "build": build["name"],
            "status": game.get("status", "Untested"),
        }

        def runner():
            self._append_log(f"[LAUNCH] {game['title']} ({build['name']})")
            self._append_log(f"[CMD] {' '.join(cmd)}")
            try:
                proc = subprocess.Popen(
                    cmd,
                    cwd=os.path.dirname(exe_path),
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                )
                if proc.stdout:
                    for line in proc.stdout:
                        clean = line.rstrip()
                        if clean:
                            self._append_log(clean)
                code = proc.wait()
                self._append_log(f"[EXIT] code {code}")
            except Exception as e:
                self._append_log(f"[ERROR] {e}")

        threading.Thread(target=runner, daemon=True).start()
        return {"ok": True, "state": self.get_state()}

    def get_logs(self):
        with self._lock:
            return {
                "logs": list(self._logs),
                "last_launch": self._last_launch_info,
            }

    def clear_logs(self):
        with self._lock:
            self._logs = []
        return {"ok": True}


def main():
    global _WINDOW
    api = KytyApi()
    html_path = get_resource_path(os.path.join("ui", "index.html"))
    _WINDOW = webview.create_window(
        "KytyPS5 Manager",
        url=html_path,
        js_api=api,
        width=1060,
        height=680,
        min_size=(860, 540),
        background_color="#000000",
    )
    webview.start(debug=False, http_server=True)


if __name__ == "__main__":
    main()
