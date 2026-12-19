#!/usr/bin/env python3
"""Build gate: the launcher page must not talk on a service port, and must not launch anything by itself.

Why: on this firmware a message sent to a service that is not reading is a synchronous call that does not return, so
the page freezes on its last frame; and launching a service from the boot path puts the launcher behind it. Both were
in the 8.9.148-8.9.159 range. This gate runs after the bundle is written and before the package is signed.

What fails the build:
  * any service-port API in the page: sendMessage, addMessagePortListener, request*MessagePort, tizen.messageport
  * any launchAppControl that is not marked on its own line with "gate-allow: user action"
  * a page that has no service-port API left while app/bridge/service.js no longer has one either (a gate that can
    pass for the wrong reason)

Usage: python3 tools/gate-boot-clean.py [--quiet]
"""
import os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "app")

FORBIDDEN = [
    (re.compile(r"sendMessage"), "a message on a service port"),
    (re.compile(r"addMessagePortListener"), "a listener on a service port"),
    (re.compile(r"request[A-Za-z]*MessagePort"), "a request for a service port"),
    (re.compile(r"tizen\.messageport"), "the message-port API"),
]
LAUNCH = re.compile(r"launchAppControl\s*\(")

def page_files():
    out = []
    html = os.path.join(APP, "index.html")
    if os.path.isfile(html):
        out.append(html)
    jsdir = os.path.join(APP, "js")
    for name in sorted(os.listdir(jsdir)):
        if not name.endswith(".js"):
            continue
        out.append(os.path.join(jsdir, name))
    return out

def main():
    quiet = "--quiet" in sys.argv
    bad = []
    for path in page_files():
        rel = os.path.relpath(path, ROOT)
        for i, line in enumerate(open(path, encoding="utf-8", errors="ignore"), 1):
            for rx, why in FORBIDDEN:
                if rx.search(line):
                    bad.append("%s:%d: %s (%s)" % (rel, i, why, line.strip()[:120]))
            if LAUNCH.search(line) and "gate-allow: user action" not in line:
                bad.append("%s:%d: launchAppControl outside a user action (%s)" % (rel, i, line.strip()[:120]))
    service = os.path.join(APP, "bridge", "service.js")
    svc = open(service, encoding="utf-8", errors="ignore").read() if os.path.isfile(service) else ""
    if "addMessagePortListener" not in svc:
        bad.append("app/bridge/service.js: no addMessagePortListener - the gate would pass for the wrong reason")
    if bad:
        print("gate-boot-clean: FAILED")
        for b in bad:
            print("  " + b)
        return 1
    if not quiet:
        print("gate-boot-clean: ok - no service-port API in the page, no unmarked launch")
    return 0

if __name__ == "__main__":
    sys.exit(main())
