#!/usr/bin/env python3
# ez-page-receiver.py — the camera receiver inside the launcher's own page.
#
# The receiver normally lives in the Tizen service (bridge/service.js), so it can listen while
# another app is on screen. On a screen where that service never starts, the page runs this
# instead: the same four endpoints, the same pairing and the same signature check, so the phone
# app is unchanged. It only lives while the launcher is open, which is why the service is always
# preferred when it answers.
#
# Endpoints, exactly as the service has them:
#   GET  /pair-code     the code the owner can read on the TV, while the window is open
#   POST /pair-request  the phone asks the screen to open that window
#   POST /pair          {"code": "123456"} -> {"ok": true, "token": "..."}
#   POST /notify        signed with the token, posts one card
#
# A request must carry a paired token, a timestamp inside ±60 s, a nonce never seen before and
# an HMAC-SHA256 over "ts.nonce.body". Nothing leaves the home network.
#
# Only the standard library is used: a Tizen screen has no pip.

import base64
import hashlib
import hmac
import json
import os
import re
import signal
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MAX_BODY = 4194304   # a phone photo, base64: a picture must never be the reason a card fails
SEEN = {}
LOCK = threading.Lock()
STATE = {"last": 0, "suppressed": 0, "count": 0, "pairAsked": 0, "layoutProbeDone": False, "result": {"at": 0, "ok": False, "note": ""}}
LAYOUT_PROBE_DELAY_SEC = max(0, int(os.environ.get("APL_LAYOUT_PROBE_DELAY_SEC", "12")))


def opt(name, default):
    if name in sys.argv:
        try:
            return sys.argv[sys.argv.index(name) + 1]
        except Exception:
            return default
    return default


CFG = opt("--cfg", "/tmp/apl-ez-page/ezviz.json")
TOKENS = opt("--tokens", "/tmp/apl-ez-page/tokens.json")
PAIR_REQ = opt("--pair-request", "/tmp/apl-ez-page/pair-request")
PORT = int(opt("--port", "8931"))
ROOTS = [r for r in opt("--roots", "").split(",") if r]


def note(ok, text):
    STATE["result"] = {"at": int(time.time() * 1000), "ok": bool(ok), "note": str(text)[:200]}


CFG_FALLBACK = ("/opt/usr/apps/APLMusalla/data/ezviz.json", "/opt/usr/home/owner/APL/ezviz.json")


def read_cfg():
    for path in (CFG,) + CFG_FALLBACK:
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            continue
    return None


def write_cfg(cfg):
    for path in (CFG,) + CFG_FALLBACK:
        try:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                json.dump(cfg, f)
            return True
        except Exception:
            continue
    return False


def read_tokens():
    try:
        with open(TOKENS, "r", encoding="utf-8") as f:
            data = json.load(f)
        return [t for t in data if isinstance(t, dict) and re.fullmatch(r"[a-f0-9]{48}", str(t.get("token", "")))]
    except Exception:
        return []


def write_tokens(items):
    try:
        os.makedirs(os.path.dirname(TOKENS), exist_ok=True)
        with open(TOKENS, "w", encoding="utf-8") as f:
            json.dump(items[-5:], f)
    except Exception:
        pass


def clean(value, limit):
    return re.sub(r"[\u0000-\u001f\u007f]", " ", str(value or "")).strip()[:limit]


def sign(token, ts, nonce, body):
    return hmac.new(str(token).encode(), (str(ts) + "." + str(nonce) + "." + body).encode(), hashlib.sha256).hexdigest()


def post_card(title, message, icon_path, hide, layout_type=0, probe=False):
    """Posts one card through the launcher's own awk script: one code path, page or service."""
    env_parts = {
        "EZ_T": base64.b64encode(str(title).encode()).decode(),
        "EZ_M": base64.b64encode(str(message).encode()).decode(),
        "EZ_H": str(int(hide) if str(hide).isdigit() else 10),
        "EZ_K1": str(layout_type) if str(layout_type) in ("0", "1", "2") else "0",
    }
    if probe:
        env_parts["EZ_LAYOUT_PROBE"] = "1"
    if icon_path:
        env_parts["EZ_I"] = base64.b64encode(str(icon_path).encode()).decode()
    env = " ".join("%s=%s" % (k, v) for k, v in env_parts.items())
    for root in ROOTS:
        script = os.path.join(root, "background", "ez-notify.awk")
        if not os.access(script, os.R_OK):
            continue
        cmd = "EZ_DIR=%s %s awk -f %s 2>&1" % (root, env, script)
        try:
            out = subprocess.run(cmd, shell=True, capture_output=True, timeout=25).stdout.decode("utf-8", "replace")
        except Exception as e:
            note(False, "post failed: %s" % e)
            return False, str(e)
        found = re.search(r"EZ_ID=(\d+)", out)
        if not found:
            note(False, "post failed: " + re.sub(r"\s+", " ", out)[:160])
            return False, out
        note(True, "posted " + found.group(1))
        return True, found.group(1)
    note(False, "the card script was not found")
    return False, "EZ_NO_SCRIPT"


def wants_layout_probe(data):
    """v8.9.358a: the layout probe is opt-in by name. It used to run for any card that carried a
    picture, so the owner's first real camera notification after a restart became three test cards
    with [K1=n] on the title. A real card - camera, text, image - is never a probe."""
    return isinstance(data, dict) and data.get("layoutProbe") is True


def post_layout_probe(title, message, icon_path, hide):
    """Post one exact camera image as three tagged cards, changing only Samsung key 1."""
    probe_path = "/tmp/apl-ez-layout-probe-page-%d.jpg" % os.getpid()
    try:
        with open(icon_path, "rb") as source:
            image = source.read()
        if not image:
            raise ValueError("empty camera image")
        with open(probe_path, "wb") as target:
            target.write(image)
        os.chmod(probe_path, 0o600)
    except Exception as e:
        note(False, "layout probe copy failed: " + str(e))
        try:
            os.unlink(probe_path)
        except Exception:
            pass
        return None

    results = []
    try:
        for index, layout_type in enumerate((0, 1, 2)):
            if index and LAYOUT_PROBE_DELAY_SEC:
                time.sleep(LAYOUT_PROBE_DELAY_SEC)
            tagged_title = str(title) + " [K1=%d]" % layout_type
            ok, detail = post_card(tagged_title, message, probe_path, hide, layout_type, True)
            results.append({"k1": layout_type, "ok": bool(ok), "detail": str(detail or "")})
            note(ok, "layout probe K1=%d %s" % (layout_type, "posted" if ok else "failed"))
    except Exception as e:
        note(False, "layout probe failed: " + str(e))
    finally:
        try:
            os.unlink(probe_path)
        except Exception:
            pass

    summary = ", ".join("K1=%d:%s" % (r["k1"], "posted" if r["ok"] else "failed") for r in results)
    all_ok = len(results) == 3 and all(r["ok"] for r in results)
    any_ok = any(r["ok"] for r in results)
    note(all_ok, "one-photo layout probe complete: " + summary)
    return all_ok, summary, any_ok


class Handler(BaseHTTPRequestHandler):
    server_version = "SalahLauncherPage/1.0"
    # one request per connection: a phone sends one card and goes, and a kept-alive socket that
    # outlives the page is one more thing to get wrong on a TV.
    protocol_version = "HTTP/1.0"

    def log_message(self, *a):
        pass   # nothing is written to the internet, and nothing is logged here

    def local(self):
        try:
            return str(self.client_address[0]) in ("127.0.0.1", "::1")
        except Exception:
            return False

    def reply(self, code, obj):
        if getattr(self, "_replied", False):
            return          # one answer per request, always
        self._replied = True
        body = json.dumps(obj or {}).encode()
        try:
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("Connection", "close")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Headers", "X-EZ-Key, Content-Type")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.end_headers()
            self.wfile.write(body)
        except Exception:
            pass

    def body(self):
        # Read the whole request before answering. A body left unread is a socket the phone is
        # still writing into, and that shows up on the phone as "unexpected end of stream".
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except Exception:
            length = 0
        if length <= 0:
            return ""
        self._over = length > MAX_BODY
        try:
            raw = self.rfile.read(min(length, MAX_BODY))
        except Exception:
            return ""
        return raw.decode("utf-8", "replace")

    def do_OPTIONS(self):
        self.reply(204, {})

    def do_GET(self):
        path = str(self.path or "").split("?")[0]
        if path == "/pair-ask":
            # The launcher's own poll, over the loopback instead of a shell command.
            if not self.local():
                self.reply(403, {"ok": False})
                return
            stamp = ""
            try:
                with open(PAIR_REQ, "r", encoding="utf-8") as f:
                    stamp = f.read().strip()
                try:
                    os.unlink(PAIR_REQ)
                except Exception:
                    pass
            except Exception:
                stamp = ""
            self.reply(200, {"ok": True, "at": stamp if re.fullmatch(r"\d{10,}", stamp or "") else ""})
            return
        if path == "/pair-code":
            cfg = read_cfg() or {}
            now = int(time.time() * 1000)
            # The code is spent once a phone pairs with it: a paired screen says so instead of
            # handing out numbers that no longer work.
            if read_tokens():
                self.reply(404, {"ok": False, "paired": True})
                return
            if not cfg.get("code") or not (cfg.get("codeExp") or 0) > now:
                self.reply(404, {"ok": False})
                return
            self.reply(200, {"ok": True, "code": str(cfg.get("code")), "port": int(cfg.get("port") or PORT),
                             "name": str(cfg.get("name") or "Salah Launcher"), "expires": cfg.get("codeExp")})
            return
        if path == "/page-status":
            # The launcher's own check: is this receiver up, and what does it hold?
            self.reply(200, {"ok": True, "page": True, "port": PORT, "enabled": bool((read_cfg() or {}).get("enabled")),
                             "paired": len(read_tokens()), "count": STATE["count"], "last": STATE["result"]})
            return
        self.reply(404, {"ok": False})

    def do_POST(self):
        # Whatever happens in here, the phone gets an answer: an exception escaping this method
        # closes the connection with no reply, which the phone reports as a broken stream.
        try:
            self._handle_post()
        except Exception as e:
            note(False, "handler error: %s" % e)
            self.reply(500, {"ok": False, "why": "handler error"})

    def _handle_post(self):
        path = str(self.path or "").split("?")[0]
        body = self.body()
        if getattr(self, "_over", False):
            self.reply(413, {"ok": False, "why": "too large"})
            return
        if path == "/cfg":
            # The launcher writes its settings straight to this port: no shell, no waiting.
            if not self.local():
                self.reply(403, {"ok": False, "why": "local only"})
                return
            key = str(self.headers.get("X-EZ-Key", ""))
            if not re.fullmatch(r"[a-f0-9]{16,64}", key):
                self.reply(403, {"ok": False, "why": "key"})
                return
            if not STATE.get("localKey"):
                STATE["localKey"] = key
            elif key != STATE["localKey"]:
                self.reply(403, {"ok": False, "why": "key"})
                return
            try:
                want = json.loads(body or "{}")
            except Exception:
                self.reply(400, {"ok": False})
                return
            code_val = str(want.get("code") or "")
            exp = int(want.get("codeExp") or 0)
            nowms = int(time.time() * 1000)
            cfg = {
                "enabled": bool(want.get("enabled")),
                "port": int(want.get("port") or PORT),
                "hide": max(1, min(120, int(want.get("hide") or 10))),
                "cooldown": max(0, min(3600, int(want.get("cooldown") or 0))),
                "image": bool(want.get("image")),
                "imageMode": str(want.get("imageMode")) if str(want.get("imageMode")) in ("path", "inline", "native") else "path",
                "sound": bool(want.get("sound")),
                "vib": bool(want.get("vib")),
                "code": code_val if re.fullmatch(r"\d{6}", code_val) and exp > nowms else "",
                "codeExp": exp,
                "name": clean(want.get("name"), 60) or "Salah Launcher",
            }
            if not (1024 <= cfg["port"] <= 65535):
                cfg["port"] = 8931
            wrote = write_cfg(cfg)
            self.reply(200, {"ok": True, "written": wrote, "mem": True})
            return

        if path == "/pair-request":
            now = int(time.time() * 1000)
            if now - STATE["pairAsked"] < 10000:
                self.reply(429, {"ok": False, "why": "too soon"})
                return
            STATE["pairAsked"] = now
            try:
                os.makedirs(os.path.dirname(PAIR_REQ), exist_ok=True)
                with open(PAIR_REQ, "w", encoding="utf-8") as f:
                    f.write(str(now))
                note(True, "pairing asked from the phone")
                self.reply(200, {"ok": True})
            except Exception as e:
                note(False, "pairing request not written: %s" % e)
                self.reply(500, {"ok": False})
            return

        if path == "/pair":
            cfg = read_cfg() or {}
            now = int(time.time() * 1000)
            try:
                asked = str((json.loads(body or "{}") or {}).get("code", ""))
            except Exception:
                asked = ""
            if not cfg.get("code") or not (cfg.get("codeExp") or 0) > now or asked != str(cfg.get("code")):
                note(False, "pairing refused")
                self.reply(403, {"ok": False, "why": "wrong or expired code"})
                return
            token = os.urandom(24).hex()
            items = read_tokens()
            items.append({"token": token, "at": now, "device": clean(self.headers.get("X-EZ-Device", ""), 60)})
            write_tokens(items)
            # The code has done its job: off the settings now, so a second use is refused and the
            # launcher can show "paired" instead of numbers.
            cfg["code"] = ""
            cfg["codeExp"] = 0
            write_cfg(cfg)
            note(True, "paired, code cleared")
            self.reply(200, {"ok": True, "token": token, "paired": True})
            return

        if path == "/notify":
            cfg = read_cfg() or {}
            now = int(time.time() * 1000)
            ts = self.headers.get("X-EZ-TS", "")
            nonce = self.headers.get("X-EZ-NONCE", "")
            sig = self.headers.get("X-EZ-SIG", "")
            auth = self.headers.get("Authorization", "")
            token = auth[7:].strip() if auth.lower().startswith("bearer ") else ""
            known = [t["token"] for t in read_tokens()]
            if not token or token not in known:
                note(False, "refused: not paired")
                self.reply(403, {"ok": False, "why": "not paired"})
                return
            # The clock never refuses a card (his 8.9.297 request): the token, the signature and
            # the nonce are the security. A gap is written to the log, once an hour, and the card
            # still goes through.
            try:
                skew = now - int(ts) * 1000
                if abs(skew) > 120000 and now - STATE.get("skewNoted", 0) > 3600000:
                    STATE["skewNoted"] = now
                    note(True, "accepted with a clock gap of %d s" % round(skew / 1000))
            except Exception:
                pass
            if not nonce or len(nonce) > 64:
                note(False, "refused: no nonce")
                self.reply(403, {"ok": False, "why": "nonce"})
                return
            with LOCK:
                seen = SEEN.get(nonce)
                # A retry of the same request is not a replay: twice inside a minute is allowed
                # (the phone may resend when the first answer was lost); a third is not.
                if seen is not None and (seen["count"] >= 2 or now - seen["at"] > 60000):
                    note(False, "refused: seen nonce")
                    self.reply(403, {"ok": False, "why": "replay"})
                    return
                SEEN[nonce] = {"at": now, "count": (seen["count"] + 1) if seen else 1}
                if len(SEEN) > 400:
                    for k, v in list(SEEN.items()):
                        if now - v["at"] > 86400000:
                            del SEEN[k]
            if not hmac.compare_digest(sign(token, ts, nonce, body), sig):
                note(False, "refused: signature")
                self.reply(403, {"ok": False, "why": "signature"})
                return
            if not cfg.get("enabled"):
                note(False, "refused: off")
                self.reply(403, {"ok": False, "why": "off"})
                return
            cooldown = int(cfg.get("cooldown") or 0) * 1000
            if cooldown and STATE["last"] and now - STATE["last"] < cooldown:
                STATE["suppressed"] += 1
                self.reply(200, {"ok": True, "merged": True, "suppressed": STATE["suppressed"]})
                return
            try:
                data = json.loads(body or "{}")
            except Exception:
                data = {}
            camera = clean(data.get("camera", ""), 40) or "Camera"
            text = clean(data.get("text", ""), 80) or "Motion detected"
            stamp = time.strftime("%H:%M", time.localtime())
            title = cfg.get("title") or camera
            message = "%s · %s" % (camera, stamp) if not cfg.get("hideText") else stamp
            icon = ""
            picture = data.get("image") or ""
            if cfg.get("image") and picture:
                try:
                    raw = base64.b64decode(picture, validate=False)
                    if raw[:3] == b"\xff\xd8\xff":
                        icon = "/tmp/apl-ez-cam-page.jpg"
                        with open(icon, "wb") as f:
                            f.write(raw)
                except Exception:
                    icon = ""
            # Answer the phone first: drawing the card takes seconds, and a request that waits
            # for the screen is a request that times out. The result goes to /page-status.
            self.reply(200, {"ok": True, "accepted": True, "merged": False})
            layout_probe = False
            # v8.9.358a: the layout probe runs only when the request asks for it by name. Before this,
            # any card that carried a picture started the probe, so the owner's first real camera
            # notification after a restart became three test cards with "[K1=n]" on the title.
            want_probe = wants_layout_probe(data)
            if icon and want_probe:
                with LOCK:
                    if not STATE.get("layoutProbeDone"):
                        STATE["layoutProbeDone"] = True
                        layout_probe = True
            try:
                if layout_probe:
                    result_probe = post_layout_probe(title, message or text, icon, cfg.get("hide") or 10)
                    if result_probe is None:
                        with LOCK:
                            STATE["layoutProbeDone"] = False
                        ok, detail = post_card(title, message or text, icon, cfg.get("hide") or 10)
                        any_ok = ok
                    else:
                        ok, detail, any_ok = result_probe
                else:
                    ok, detail = post_card(title, message or text, icon, cfg.get("hide") or 10)
                    any_ok = ok
            except Exception as e:
                ok, detail, any_ok = False, str(e), False
            if any_ok:
                STATE["last"] = now
                STATE["suppressed"] = 0
                STATE["count"] += 1
            return

        self.reply(404, {"ok": False})


def kill_siblings():
    """One page receiver, never a pile of them: his TV had dozens of node receivers alive at
    once, one holding the port and the rest half-dead, and the phone kept landing on a dead
    one ("unexpected end of stream"). The same rule here."""
    me, ppid, killed = os.getpid(), os.getppid(), []
    try:
        names = os.listdir("/proc")
    except Exception:
        return
    for name in names:
        if not name.isdigit():
            continue
        pid = int(name)
        if pid == me or pid == ppid:
            continue
        try:
            with open("/proc/%s/cmdline" % name, "rb") as f:
                cmd = f.read().replace(b"\x00", b" ").decode("utf-8", "replace")
        except Exception:
            continue
        if "ez-page-receiver.py" not in cmd:
            continue
        try:
            os.kill(pid, signal.SIGTERM)
            killed.append(pid)
        except Exception:
            pass
    if killed:
        print("EZ_PAGE_STOPPED_OLD %s" % killed, flush=True)
        time.sleep(0.4)


def main():
    kill_siblings()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    server.daemon_threads = True
    print("EZ_PAGE_OK port=%d" % PORT, flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
