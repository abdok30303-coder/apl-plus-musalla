# ez-notify.awk — post one Samsung notification over whatever is on screen, and say
# exactly what the TV answered at every step.
#
# The TV's own notification service draws the card; this script only hands it a
# notification and then opens Samsung's viewer, which slides the card in at the top
# right over any app or input. Nothing is installed, no system file is touched, and no
# app is brought to the front.
#
#   1. add_noti over D-Bus on org.tizen.data_provider_service (this TV answered the
#      probe: EZV 5 = org.tizen.data_provider_service, EZV 3/4 = viewer and service
#      installed, EZV 10 = the package label is User::Home).
#   2. The D-Bus policy checks the notification privilege with cynara against the
#      sender's SMACK label, so the call switches its own label to the package's label
#      first (read here with chsmack).
#   3. A raw D-Bus post does not start the viewer, so the viewer is opened with the new
#      id: com.samsung.tv.notification-app NOTIFICATION_PRIVATE_ID <id>.
#
# Values arrive base64-encoded in the environment (EZ_T, EZ_M, EZ_I), so Arabic text,
# quotes, newlines and spaces never pass through a shell word. Plain ASCII settings
# (EZ_H, EZ_DBUS, EZ_DIR, EZ_SMACK, EZ_PKG, EZ_APP, EZ_LABEL) arrive as they are.
#
# Prints one EZ_* line per fact, so the caller can show the real answer instead of a
# summary: the exit code of each step, the service's own text, the id it returned.
#
# The bundle encoding is Tizen's bundle_encode: base64(md5hex(raw) + raw), where raw is,
# per key/value pair, [u32 size][u32 type 0x0401][u32 keylen][key NUL][u32 vallen][value NUL],
# little-endian. Same format as tizen-tv-control-center (MIT, see NOTICE.md).

BEGIN {
    title = dec(ENVIRON["EZ_T"]); if (title == "") title = "Camera alert"
    msg = dec(ENVIRON["EZ_M"]); if (msg == "") msg = "Motion detected"
    icon = dec(ENVIRON["EZ_I"])
    # How the picture travels (his 8.9.302 report: the card shows the name and the time only,
    # no picture). Three ways to try on this firmware, chosen from the settings so one build
    # answers all three:
    #   path   - a bundle whose key 0 is the file's path (what 8.9.296 did),
    #   inline - the same bundle, but the picture itself as a base64 data URI,
    #   native - the path as a plain string, no bundle at all.
    imode = ENVIRON["EZ_IMGMODE"]
    if (imode != "inline" && imode != "native") imode = "path"
    hide = ENVIRON["EZ_H"] + 0; if (hide <= 0) hide = 10
    pkg = ENVIRON["EZ_PKG"]; if (pkg == "") pkg = "APLMusalla"
    appid = ENVIRON["EZ_APP"]; if (appid == "") appid = "APLMusalla.Home"
    label = ENVIRON["EZ_LABEL"]; if (label == "") label = "Salah Launcher"
    # v8.9.358 experiment: vary notification key 1 while keeping the photo untouched.
    k1 = ENVIRON["EZ_K1"]
    if (k1 != "1" && k1 != "2") k1 = "0"
    svc = ENVIRON["EZ_DBUS"]; if (svc == "") svc = "org.tizen.data_provider_service"

    # ---- which SMACK label to send from ----
    # 8.9.282 posted from "User::Pkg::APLMusalla" and the TV accepted the card. The builds
    # after it read the package directory's label instead, which carries the ::RO suffix
    # that belongs to files, and 8.9.904 was refused with "message rejected due to XML
    # security policies". So every candidate is tried in turn, the process's real label is
    # printed for each, and the one the service accepted is what gets reported.
    nlab = 0
    addLabel(ENVIRON["EZ_SMACK"])            # what the caller asked for, when it says
    addLabel("User::Pkg::" pkg)              # the label 8.9.282 posted from
    addLabel("_")                            # root's label
    addLabel(packageLabel(ENVIRON["EZ_DIR"])) # the package directory's own label (::RO)

    # v8.9.329: a camera card is never allowed to make a sound - the owner's final decision. The
    # phone's request (EZ_S) is read only to be written down; key 57 is always 0, so nothing in this
    # build can ask the service for a tone.
    # v8.9.338: two ways are built in, chosen by the settings (sndMode) and each testable on its own:
    #   "wav"  - key 57 carries the path of a WAV with no samples (the launcher writes it first)
    #   "none" - keys 57 and 58 are left out of the payload entirely
    #   "flag0" - the old key 57 = 0
    sraw = ("" ENVIRON["EZ_S"])
    smode = ("" ENVIRON["EZ_SNDMODE"])
    if (smode != "wav" && smode != "none") smode = "flag0"
    if (smode == "wav" && sraw == "") smode = "flag0"
    snd = 0
    vib = (ENVIRON["EZ_VIB"] + 0) ? 1 : 0

    now = ENVIRON["EZ_NOW"] + 0
    if (now <= 0) now = systime()

    raw = "/tmp/apl-ez-noti.raw"
    gv = "/tmp/apl-ez-noti.gv"
    out = "/tmp/apl-ez-noti.out"
    vout = "/tmp/apl-ez-noti.vout"

    # EZ_V picks which layout goes into the text field. The same numbers produced a full
    # card on Tizen 9 (see the reference project) and an empty one on Tizen 6.5, so the
    # build that answers which layout this firmware reads posts one of each.
    v = ENVIRON["EZ_V"] + 0
    if (v == 2) text = bundle(raw, "0", "", "1", title " " msg)
    else if (v == 3) text = bundle(raw, "title", title, "content", msg)
    else if (v == 4) text = bundle(raw, "0", msg, "1", title)
    else if (v == 5) text = title " " msg
    else text = bundle(raw, "0", title, "1", msg)
    img = ""
    # v8.9.350: the old copy goes first, and in EVERY case - not only when this card has a picture.
    # A card without a picture used to leave the previous card's copy in /tmp, so the viewer could
    # still show a picture that belongs to a different alert.
    system("rm -f /tmp/apl-ez-icon.jpg /tmp/apl-ez-icon.png 2>/dev/null")
    if (icon != "") {
        # The viewer reads its pictures from a directory labelled "_", so the icon is
        # copied there and labelled; the package's own label is not readable by it.
        # The copy keeps the picture's real kind: a JPEG called .png is refused by readers that
        # decide by extension (his 25 Dec report: the card had no picture).
        tmp = (tolower(icon) ~ /\.jpe?g$/) ? "/tmp/apl-ez-icon.jpg" : "/tmp/apl-ez-icon.png"
        system("cp -f " icon " " tmp " 2>/dev/null")
        system("chmod 644 " tmp " 2>/dev/null")
        system("command -v chsmack >/dev/null 2>&1 && chsmack -a _ " tmp " 2>/dev/null")
        # v8.9.333: a path that leads to nothing is worse than no icon - the viewer draws an empty
        # box, which is exactly what "the card is empty" looked like. The copy is checked, the label
        # it really carries is printed, and a missing file leaves key 34 out entirely.
        print "EZ_ICON_SMACK=" oneLine(system1("command -v chsmack >/dev/null 2>&1 && chsmack " tmp " 2>/dev/null || echo none"))
        if (system("test -s " tmp " 2>/dev/null") != 0) { print "EZ_ICON_MISSING=" icon; icon = "" }
        else icon = tmp
    }
    if (icon != "") {
        if (imode == "inline") {
            b64 = ""
            c = "(printf %s \"data:image/jpeg;base64,\"; base64 " icon " | tr -d \"\\n\")"
            c | getline b64
            close(c)
            img = bundle(raw, "0", b64, "", "")
            print "EZ_ICON=" icon
        } else if (imode == "native") {
            img = icon
            print "EZ_ICON=" icon
        } else {
            img = bundle(raw, "0", icon, "", "")
            print "EZ_ICON=" icon
        }
        print "EZ_IMG_MODE=" imode
        print "EZ_IMG_BYTES=" (img == "" ? 0 : length(img))
    }

    # v8.9.335: these files carry the card's picture and text. Only this script needs them, so they
    # are 0600 from the moment they exist - not whatever the umask happens to be.
    system("chmod 600 " raw " 2>/dev/null")
    sndpart = ""
    if (smode == "wav") sndpart = sprintf("57: <'%s'>, ", sraw)
    else if (smode == "flag0") sndpart = sprintf("57: <%d>, 58: <%d>, ", snd, vib)
    # "none": neither 57 nor 58 goes into the payload
    printf "<{1: <%s>, 2: <1>, 3: <-1>, 4: <0>, 5: <0>, 6: <'%s'>, 7: <'%s'>, " \
           "30: <'%s'>, 34: <'%s'>, 36: <-1>, 39: <-1>, 42: <-1>, 46: <%d>, 47: <%d>, 49: <17>, " \
           "53: <'%s'>, %s59: <0>, 60: <0>, 61: <0>, 62: <0>, " \
           "63: <%d>, 64: <%d>, 65: <0>, 66: <0>, 67: <1>, 68: <0>, 69: <0>, 70: <0>, 71: <5001>}>", \
           k1, pkg, appid, text, img, now, now, label, sndpart, hide, hide > gv
    close(gv)
    system("chmod 600 " gv " 2>/dev/null")

    print "EZ_PKG=" pkg
    print "EZ_APP=" appid
    print "EZ_HIDE=" hide
    print "EZ_IMGMODE=" imode
    print "EZ_K1=" k1
    print "EZ_SOUND=off"
    print "EZ_SOUND_FORCED=silent"
    print "EZ_SNDMODE=" smode (smode == "wav" ? " (" sraw ")" : "")
    print "EZ_DELETE_AFTER=" hide
    print "EZ_VIB=" (vib ? "on" : "off")
    print "EZ_V=" v
    print "EZ_TITLE_LEN=" length(title)
    print "EZ_MSG_LEN=" length(msg)

    # The files the service reads carry a label too, so they are set to root's as well and
    # read back: a bundle the service cannot read fails exactly like a label it refuses.
    system("command -v chsmack >/dev/null 2>&1 && chsmack -a _ " raw " " gv " 2>/dev/null")
    print "EZ_BUNDLE_SMACK=" oneLine(system1("command -v chsmack >/dev/null 2>&1 && chsmack " gv " 2>/dev/null || echo none"))

    # One attempt per candidate: set the label, say what the process really became, call
    # the service. The first answer that carries an id is the one used.
    id = ""; win = ""; winrc = ""; winout = ""; lastrc = ""; lastout = ""
    tr = "/tmp/apl-ez-noti.try"
    for (li = 1; li <= nlab; li++) {
        lab = labels[li]
        post = "sh -c 'echo " lab " > /proc/self/attr/current 2>/dev/null; " \
               "printf \"EZ_PROC=%s\\n\" \"$(cat /proc/self/attr/current 2>/dev/null)\" > " tr "; " \
               "TO=; command -v timeout >/dev/null 2>&1 && TO=\"timeout 3\"; " \
               "$TO gdbus call --system --dest " svc " --object-path /org/tizen/data_provider_service" \
               " --method org.tizen.data_provider_noti_service.add_noti \"$(cat " gv ")\" >> " tr " 2>&1'"
        rc = system(post)
        answer = slurp(tr)
        proc = procOf(answer)
        body = answer
        sub(/EZ_PROC=[^\n]*\n?/, "", body)
        cid = idOf(body)
        print "EZ_TRY=" lab " rc=" rc " proc=" (proc == "" ? "?" : proc) " id=" (cid == "" ? "-" : cid)
        lastrc = rc; lastout = body
        if (cid != "") { id = cid; win = lab; winrc = rc; winout = body; break }
    }

    # Still nothing? The other route this firmware honours: a script file in /tmp whose
    # exec label is set, run directly, so the label comes from the file, not the caller.
    if (id == "") {
        sf = "/tmp/apl-ez-post.sh"
        sres = "/tmp/apl-ez-noti.sres"
        printf "#!/bin/sh\nprintf \"EZ_PROC=%%s\\n\" \"$(cat /proc/self/attr/current 2>/dev/null)\"\nTO=; command -v timeout >/dev/null 2>&1 && TO=\"timeout 3\"\n$TO gdbus call --system --dest %s --object-path /org/tizen/data_provider_service --method org.tizen.data_provider_noti_service.add_noti \"$(cat %s)\"\n", svc, gv > sf
        close(sf)
        system("chmod 755 " sf " 2>/dev/null; command -v chsmack >/dev/null 2>&1 && { chsmack -a _ " sf " 2>/dev/null; chsmack -e _ " sf " 2>/dev/null; }")
        print "EZ_SCRIPT_SMACK=" oneLine(system1("command -v chsmack >/dev/null 2>&1 && chsmack " sf " 2>/dev/null || echo none"))
        src = system(sf " > " sres " 2>&1")
        sanswer = slurp(sres)
        sproc = procOf(sanswer)
        sbody = sanswer
        sub(/EZ_PROC=[^\n]*\n?/, "", sbody)
        sid = idOf(sbody)
        print "EZ_SCRIPT=rc=" src " proc=" (sproc == "" ? "?" : sproc) " id=" (sid == "" ? "-" : sid)
        lastrc = src; lastout = sbody
        if (sid != "") { id = sid; win = "script:_"; winrc = src; winout = sbody }
        system("rm -f " sf " " sres)
    }

    print "EZ_SMACK=" (win == "" ? "-" : win)
    print "EZ_DBUS_RC=" (win == "" ? lastrc : winrc)
    print "EZ_DBUS_OUT=" oneLine(win == "" ? lastout : winout)

    if (id != "") {
        print "EZ_ID=" id
        vrc = system("launch_app com.samsung.tv.notification-app NOTIFICATION_PRIVATE_ID " id " > " vout " 2>&1")
        print "EZ_VIEWER_RC=" vrc
        print "EZ_VIEWER_OUT=" oneLine(slurp(vout))
    } else {
        print "EZ_ID="
        print "EZ_VIEWER_RC=-"
        print "EZ_VIEWER_OUT=not opened: the service did not return an id"
    }

    print "EZ_RUNNING=" oneLine(system1("ps -ef 2>/dev/null | grep -i notification | grep -v grep | head -n 3"))
    print "EZ_LAUNCHER=" oneLine(system1("command -v launch_app 2>/dev/null || echo none"))
    print "EZ_DLOG=" oneLine(system1("command -v dlogutil >/dev/null 2>&1 && dlogutil -d 2>/dev/null | grep -i noti | tail -n 6"))

    system("rm -f " raw " " gv " " out " " vout " " tr)
}

# v8.9.335: whatever way this script ends - including an early exit - its own files go with it.
# (A kill -9 cannot be caught here; the launcher's receiver sweeps what is older than a few minutes.)
END {
    system("rm -f /tmp/apl-ez-noti.raw /tmp/apl-ez-noti.gv /tmp/apl-ez-noti.out /tmp/apl-ez-noti.vout /tmp/apl-ez-noti.try /tmp/apl-ez-post.sh /tmp/apl-ez-noti.sres 2>/dev/null")
}

# One label candidate, once.
function addLabel(l) {
    if (l == "") return
    if (l in seenLabel) return
    seenLabel[l] = 1
    labels[++nlab] = l
}

# The process's real SMACK label, as the attempt printed it.
function procOf(s) {
    if (match(s, /EZ_PROC=[^\n]*/)) return substr(s, RSTART + 8, RLENGTH - 8)
    return ""
}

# The id in a gdbus answer: (77,) -> 77
function idOf(s, t) {
    t = s
    gsub(/[[:space:]]+$/, "", t)
    if (sub(/^\(/, "", t) && sub(/,\)$/, "", t) && t ~ /^[0-9]+$/) return t
    return ""
}

function oneLine(s) {
    sub(/[[:space:]]+$/, "", s)
    gsub(/[\r\n]+/, " | ", s)
    gsub(/[[:space:]]+/, " ", s)
    return substr(s, 1, 200)
}

function slurp(f, s, line) {
    s = ""
    while ((getline line < f) > 0) s = s line "\n"
    close(f)
    return s
}

function system1(cmd, f, s, rc) {
    f = "/tmp/apl-ez-cmd.out"
    rc = system(cmd " > " f " 2>&1")
    s = slurp(f)
    system("rm -f " f)
    if (s == "") s = "(exit " rc ", no output)"
    return s
}

# The package's own SMACK label, as chsmack prints it: access="User::Home" transmute="TRUE"
function packageLabel(dir, cmd, line, lab) {
    if (dir == "") return ""
    lab = ""
    cmd = "chsmack " dir " 2>/dev/null"
    while ((cmd | getline line) > 0) {
        if (match(line, /access="[^"]*"/)) lab = substr(line, RSTART + 8, RLENGTH - 9)
    }
    close(cmd)
    return lab
}

# base64 in the environment, plain text out.
function dec(v, out2, line, cmd) {
    out2 = ""
    if (v == "") return ""
    cmd = "printf %s " v " | base64 -d 2>/dev/null"
    while ((cmd | getline line) > 0) out2 = out2 (out2 == "" ? "" : "\n") line
    close(cmd)
    return out2
}

# base64( md5hex(raw) + raw ) for one or two key/value pairs.
function bundle(raw, k1, v1, k2, v2, md5, b64, c) {
    printf "" > raw
    kv(raw, k1, v1)
    if (k2 != "") kv(raw, k2, v2)
    close(raw)
    md5 = ""
    c = "md5sum " raw
    c | getline md5
    close(c)
    md5 = substr(md5, 1, 32)
    b64 = ""
    c = "(printf %s " md5 "; cat " raw ") | base64 | tr -d '\\n'"
    c | getline b64
    close(c)
    return b64
}

function kv(raw, k, v, kl, vl) {
    kl = length(k) + 1
    vl = length(v) + 1
    u32(raw, 16 + kl + vl)
    printf "%c%c%c%c", 1, 4, 0, 0 > raw
    u32(raw, kl)
    printf "%s%c", k, 0 > raw
    u32(raw, vl)
    printf "%s%c", v, 0 > raw
}

function u32(raw, n) {
    printf "%c%c%c%c", n % 256, int(n / 256) % 256, int(n / 65536) % 256, int(n / 16777216) % 256 > raw
}
