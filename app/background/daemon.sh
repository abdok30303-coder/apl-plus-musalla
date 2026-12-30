#!/bin/sh
# ============================================================
# APL Vetro Background Audio & Alert Supervisor Daemon (v4.18)
#   - Runs independently of the launcher UI through Vetro's root agent.
#   - Keeps the alert schedule and a detached root keeper alive across apps,
#     YouTube, Samsung TV+, IPTV and HDMI inputs.
#   - Uses PulseAudio's standard event role for Quran radio and alerts, then
#     re-binds them after every external foreground-app/source transition.
#   - Records compact, on-device diagnostics at each foreground audio handoff.
# ============================================================

# v8.9.357: the app decides whether to replace an installed daemon by this string alone, and 8.9.354
# already reported 4.23 - so a TV upgrading from the published build kept the OLD daemon and none of the
# guard changes below ever ran. The version moves whenever the daemon body changes.
DAEMON_VER="4.37"   # v8.9.376: the guard reads the bridge's own heartbeat before calling it dead
trap '' HUP 2>/dev/null || true

export PATH="/usr/bin:/bin:/usr/sbin:/sbin:/usr/local/bin:$PATH"

# v4.18: routes 0/1 carry no stream-properties on purpose: the tags reach the player through the
# PULSE_PROP environment (exported by try_url_pipelines around every route), which libpulse applies
# without any GstStructure parsing of a space-bearing value.
# v4.18: this TV's OpenMAX audio decoder dies on Shoutcast MP3 streams ("GStreamer
# encountered a general stream error" from omxaudiodec0, verified on the owner's TV
# 2026-12-03). playbin picks decoders by feature rank, so demote omxaudiodec to 0 and
# let the software MP3 decoder (avdec/mpg123/mad, whatever the build ships) take over.
GST_PLUGIN_FEATURE_RANK="omxaudiodec:0${GST_PLUGIN_FEATURE_RANK:+,$GST_PLUGIN_FEATURE_RANK}"
export GST_PLUGIN_FEATURE_RANK

# Tizen 6.5 User Execution Prevention refuses an unsigned shell file when it is
# passed to bash as a pathname, even after Vetro has written it as root. The
# daemon is deliberately loaded from its readable source through standard input
# to the signed system shell instead. Never execute $APL_DAEMON_SOURCE directly.
DAEMON_SOURCE="${APL_DAEMON_SOURCE:-/opt/usr/home/owner/APL/bg-daemon.sh}"
export APL_DAEMON_SOURCE="$DAEMON_SOURCE"
# v4.7: a file cannot carry a valid hash of itself (the old embedded SHA-256 never matched and blocked every
# spawn). Integrity is enforced OUTSIDE this file: the bridge/launcher refuse to pipe it unless it is a non-symlink
# owned by root ([ -O ], root is the effective uid).
# v4.16: that ownership rule is now re-checked here before every re-spawn, not just claimed in this comment
# (cgn-17 #3: the old check only looked at symlink/readable/regular, so a file that became writable by another
# account after the bridge validated it would still be piped into a root shell). The check runs only when this
# shell is root, which is the case the rule is about; a group/other-writable file is always rejected.
verify_daemon_source() {
    if [ -L "$APL_DAEMON_SOURCE" ] || [ ! -r "$APL_DAEMON_SOURCE" ] || [ ! -f "$APL_DAEMON_SOURCE" ]; then
        type log_msg >/dev/null 2>&1 && log_msg "daemon source rejected (symlink, unreadable or missing): $APL_DAEMON_SOURCE"
        return 1
    fi
    # POSIX sh only: dash/ash have no test -g/-o/-O, so read the permission bits from ls instead.
    src_bits=$(ls -l "$APL_DAEMON_SOURCE" 2>/dev/null | cut -c5-10)
    case "$src_bits" in
        *w*) type log_msg >/dev/null 2>&1 && log_msg "daemon source rejected (writable by group or other): $APL_DAEMON_SOURCE $(ls -l "$APL_DAEMON_SOURCE" 2>/dev/null | cut -c1-10)"
             return 1 ;;
    esac
    if [ "$(id -u 2>/dev/null)" = "0" ]; then
        src_uid=$(stat -c '%u' "$APL_DAEMON_SOURCE" 2>/dev/null || echo "")
        if [ -n "$src_uid" ] && [ "$src_uid" != "0" ]; then
            type log_msg >/dev/null 2>&1 && log_msg "daemon source rejected (not owned by root): $APL_DAEMON_SOURCE uid=$src_uid"
            return 1
        fi
    fi
    return 0
}

# Radio URLs reach "sh -c" as root: allow only a plain http(s) URL without quotes, spaces, backticks, $ or backslashes.
valid_url() {
    case "$1" in http://?*|https://?*) ;; *) return 1 ;; esac
    case "$1" in *[!A-Za-z0-9._~:/?#@%+=,\&-]*) return 1 ;; esac
    return 0
}

daemon_pipe() {
    verify_daemon_source || return 1
    cat "$APL_DAEMON_SOURCE" | APL_DAEMON_SOURCE="$APL_DAEMON_SOURCE" sh -s -- "$@"
}

daemon_spawn() {
    verify_daemon_source || return 1
    # A POSIX shell function cannot be passed to setsid/nohup. Start a clean
    # signed /bin/sh, then feed it this same daemon source on stdin.
    if command -v setsid >/dev/null 2>&1; then
        setsid sh -c 'cat "$APL_DAEMON_SOURCE" | APL_DAEMON_SOURCE="$APL_DAEMON_SOURCE" sh -s -- "$@"' apl-daemon "$@" </dev/null >>"$LOGFILE" 2>&1 3>&- 4>&- 5>&- &
    else
        nohup sh -c 'cat "$APL_DAEMON_SOURCE" | APL_DAEMON_SOURCE="$APL_DAEMON_SOURCE" sh -s -- "$@"' apl-daemon "$@" </dev/null >>"$LOGFILE" 2>&1 3>&- 4>&- 5>&- &
    fi
}

# IMPORTANT FOR HDMI and external video apps:
#   1) Do NOT pin PULSE_SERVER globally. Foreground apps can replace the TV's
#      audio session; each GStreamer pipeline selects a freshly validated socket.
#   2) "notification" is not a standard PulseAudio media.role. Use the standard
#      event role for our alert-style stream, so the system policy can classify it
#      instead of silently treating it as ordinary background media.
unset PULSE_SERVER PULSE_RUNTIME_PATH 2>/dev/null || true
export PULSE_PROP="media.role=event application.name=APL_Launcher application.id=APLMusalla.Home"

setup_tls_env() {
    if [ -z "$XDG_RUNTIME_DIR" ] && [ -d /run ]; then
        export XDG_RUNTIME_DIR=/run
    fi
    for cert in /etc/ssl/certs/ca-certificates.crt /etc/pki/tls/certs/ca-bundle.crt /etc/ssl/cert.pem /etc/pki/tls/cert.pem; do
        if [ -f "$cert" ]; then
            export SSL_CERT_FILE="$cert"
            export CURL_CA_BUNDLE="$cert"
            export GTLS_SYSTEM_CA_FILE="$cert"
            break
        fi
    done
}
setup_tls_env

# Tizen builds put their Pulse socket in different per-user directories. Check the
# known locations first, then make one cheap fallback scan. This is only called by
# the detached supervisor / alert worker, never by the visible launcher UI.
pulse_socket_usable() {
    pdir="$1"
    [ -n "$pdir" ] && [ -S "$pdir/native" ] || return 1
    # A socket pathname may survive an app/source transition while its server
    # does not. When pactl is available, accept only the live session it can
    # actually query. Builds without pactl still let GStreamer test the socket.
    if command -v pactl >/dev/null 2>&1; then
        PULSE_RUNTIME_PATH="$pdir" PULSE_SERVER="unix:$pdir/native" pactl info >/dev/null 2>&1 || return 1
    fi
    return 0
}

# Tizen builds put their live Pulse socket in different per-user directories.
# Revalidate it on each route repair: YouTube and HDMI can recreate the session.
find_pulse_dir() {
    if [ -n "${APL_PULSE_DIR:-}" ] && pulse_socket_usable "$APL_PULSE_DIR"; then
        echo "$APL_PULSE_DIR"
        return 0
    fi
    for pdir in /run/user/*/pulse /var/run/user/*/pulse /run/pulse /var/run/pulse /tmp/pulse-* /home/*/.config/pulse; do
        if pulse_socket_usable "$pdir"; then
            APL_PULSE_DIR="$pdir"
            echo "$pdir" > "$RUNDIR/pulse.dir" 2>/dev/null
            echo "$pdir"
            return 0
        fi
    done
    for sock in $(find /run /var/run /tmp -type s -path '*/pulse*/native' 2>/dev/null | head -n 12); do
        pdir=${sock%/native}
        if pulse_socket_usable "$pdir"; then
            APL_PULSE_DIR="$pdir"
            echo "$pdir" > "$RUNDIR/pulse.dir" 2>/dev/null
            echo "$pdir"
            return 0
        fi
    done
    APL_PULSE_DIR=""
    rm -f "$RUNDIR/pulse.dir" 2>/dev/null
    return 1
}

# v4.13: the alert must start fast. The full search above runs "pactl info" against every candidate folder and
# can wait on a dead socket; this one trusts the folder that worked last time (its socket must still exist).
# If playing through it fails, the slower full search is used by the fallback routes.
find_pulse_dir_fast() {
    fp=$(cat "$RUNDIR/pulse.dir" 2>/dev/null)
    if [ -n "$fp" ] && [ -S "$fp/native" ]; then echo "$fp"; return 0; fi
    find_pulse_dir
}

# v4.13: a pactl that waits on a dead Pulse socket must not freeze the alert (old busybox: "timeout -t N").
PTMO=""
pick_timeout() {
    if command -v timeout >/dev/null 2>&1; then
        if timeout 1 true >/dev/null 2>&1; then PTMO="timeout 5"; elif timeout -t 1 true >/dev/null 2>&1; then PTMO="timeout -t 5"; fi
    fi
}

# Keep our APL-owned event stream audible when a foreground app or HDMI transition
# changes the active sink. The APL name/role is set on every alert pipeline below,
# so this never changes the foreground app's own stream.
repair_pulse_streams() {
    command -v pactl >/dev/null 2>&1 || return 0
    pdir=$(find_pulse_dir) || return 0
    (
        export PULSE_RUNTIME_PATH="$pdir"
        export PULSE_SERVER="unix:$pdir/native"
        sink=$(pactl get-default-sink 2>/dev/null)
        [ -n "$sink" ] || sink=$(pactl info 2>/dev/null | awk -F': ' '/Default Sink:/{print $2; exit}')
        pactl list sink-inputs 2>/dev/null | awk '
            /^Sink Input #/ { sub(/#/, "", $3); id=$3; ours=0 }
            /media.name = "APL|application.name = "APL Launcher"|application.id = "APLMusalla.Home"|APL-Alert|APL Alert/ { ours=1 }
            /^$/ { if (id != "" && ours) print id; id="" }
            END { if (id != "" && ours) print id }
        ' | while read -r sid; do
            [ -n "$sid" ] || continue
            pactl set-sink-input-mute "$sid" 0 >/dev/null 2>&1
            pactl set-sink-input-volume "$sid" 100% >/dev/null 2>&1
            [ -n "$sink" ] && pactl move-sink-input "$sid" "$sink" >/dev/null 2>&1 || true
        done
    ) >/dev/null 2>&1 || true
}

unmute_pulse_streams() { repair_pulse_streams; }

# A compact view of only APL's Pulse stream. This deliberately does not dump the
# foreground app's media properties: the report is for routing state, not content.
pulse_stream_summary() {
    command -v pactl >/dev/null 2>&1 || { echo "PULSE_STREAM=pactl-missing"; return 0; }
    pdir=$(find_pulse_dir 2>/dev/null || echo "")
    [ -n "$pdir" ] || { echo "PULSE_STREAM=server-unavailable"; return 0; }
    PULSE_RUNTIME_PATH="$pdir" PULSE_SERVER="unix:$pdir/native" pactl list sink-inputs 2>/dev/null | awk '
        /^Sink Input #/ { emit(); id=$3; sub(/#/, "", id); sink="?"; cork="?"; mute="?"; role="?"; name="?"; app="?"; ours=0; seen=1 }
        /^[[:space:]]*Sink:/ { sink=$2 }
        /^[[:space:]]*Corked:/ { cork=$2 }
        /^[[:space:]]*Mute:/ { mute=$2 }
        /media.role =/ { role=$0; sub(/^.*media.role = "/, "", role); sub(/".*$/, "", role) }
        /media.name = "APL|application.name = "APL Launcher"|application.id = "APLMusalla.Home"/ { ours=1 }
        /media.name =/ { name=$0; sub(/^.*media.name = "/, "", name); sub(/".*$/, "", name) }
        /application.name =/ { app=$0; sub(/^.*application.name = "/, "", app); sub(/".*$/, "", app) }
        /^$/ { emit(); seen=0 }
        function emit() { if (seen && ours) { printf("APL_STREAM id=%s sink=%s corked=%s mute=%s role=%s name=%s app=%s\n", id, sink, cork, mute, role, name, app); found=1 } }
        END { emit(); if (!found) print "APL_STREAM=none" }
    '
}

# Pulse's full sink-input listing is expensive on several TV firmwares. The
# detached keeper, supervisor and bridge can all ask for a tick, so coalesce
# background maintenance without delaying an explicit source/alert repair.
repair_pulse_if_due() {
    now=$(date +%s 2>/dev/null || echo 0)
    prev=$(cat "$ROUTECHECK" 2>/dev/null)
    case "$now" in ''|*[!0-9]*) now=0 ;; esac
    case "$prev" in ''|*[!0-9]*) prev=0 ;; esac
    if [ "$now" -gt 0 ] && [ "$prev" -gt 0 ] && [ $((now - prev)) -lt 25 ]; then
        return 0
    fi
    [ "$now" -gt 0 ] && echo "$now" > "$ROUTECHECK" 2>/dev/null
    repair_pulse_streams
}

# Persistent state directory (survives /tmp cleanups and reboots)
DATADIR="/opt/usr/home/owner/APL/bg"
if ! mkdir -p "$DATADIR" 2>/dev/null; then
    DATADIR="/tmp/apl-bg-data"
    mkdir -p "$DATADIR" 2>/dev/null
fi
mkdir -p "$DATADIR/sounds/prayer" 2>/dev/null
# Keep the state folder to its owner. Every reader and writer goes through the root bridge (tvExec) or this
# daemon, both root, so this changes nothing for the launcher; it stops other apps on the TV from reading the
# prayer schedule, the alert config and the fired-alert log. Non-fatal: a chmod failure must never stop the daemon.
chmod 700 "$DATADIR" 2>/dev/null

# Secure runtime directory
RUNDIR=""
if [ -d /run ]; then
    mkdir -p /run/apl-bg 2>/dev/null
    chmod 755 /run/apl-bg 2>/dev/null
    if [ ! -L /run/apl-bg ] && [ -d /run/apl-bg ]; then
        RUNDIR="/run/apl-bg"
    fi
fi
if [ -z "$RUNDIR" ]; then
    mkdir -p /tmp/apl-bg 2>/dev/null
    chmod 755 /tmp/apl-bg 2>/dev/null
    if [ ! -L /tmp/apl-bg ] && [ -d /tmp/apl-bg ]; then
        RUNDIR="/tmp/apl-bg"
    fi
fi

PIDFILE="$RUNDIR/audio.pid"
# the address actually playing right now (can be a fallback mirror); URLFILE
# always keeps the user's chosen station so every start tries it first
PLAYURLFILE="$RUNDIR/radio.playurl"
URLFILE="$DATADIR/radio.url"
WANTFILE="$DATADIR/radio.want"
PAUSEFILE="$DATADIR/radio.paused"
SUPFILE="$RUNDIR/audio.sup"
LOCKDIR="$RUNDIR/audio.lock"
LOGFILE="$RUNDIR/audio.log"
PIPEFILE="$DATADIR/radio.pipe"
# v4.22: per-address route memory (survives kill_player, which drops PIPEFILE) and the
# per-boot list of routes that already failed for an address (skipped on later sweeps).
ROUTECACHEFILE="$DATADIR/radio.routecache"
BADROUTES="$RUNDIR/radio.badroutes"
ROUTECHECK="$DATADIR/pulse-repair-at"
RETRYFILE="$RUNDIR/audio.retry"
SPAWNLOCK="$RUNDIR/spawn.lock"
RETRYAT="$RUNDIR/audio.retry.at"
BACKOFFLOG="$RUNDIR/audio.backoff.logged"
BYTESFILE="$RUNDIR/audio.bytes"
STALLFILE="$RUNDIR/audio.stall"
HDMIFILE="$RUNDIR/audio.in_hdmi"
HDMINUDGE="$RUNDIR/audio.hdmi_nudge"
YIELDFILE="$RUNDIR/audio.yielded"
FOREGROUNDFILE="$DATADIR/foreground-app"

ALERTLOCK="$RUNDIR/alert.lock"
ALERTPID="$RUNDIR/alert.pid"
ALERTPLAYPID="$RUNDIR/alert.play.pid"
KEEPERPID="$DATADIR/alert-keeper.pid"
KEEPERLOCK="$RUNDIR/alert-keeper.lock"
KEEPERBEAT="$DATADIR/alert-keeper.beat"
PRAYERSCHED="$DATADIR/prayer-schedule.tsv"
TASKSCHED="$DATADIR/task-schedule.tsv"
ALERTCFG="$DATADIR/alert-config.env"
FIREDFILE="$DATADIR/alerts-fired.log"
LASTPRAYER="$DATADIR/last-prayer-fired"
LASTTASK="$DATADIR/last-task-fired"
WGTDIRCACHE="$DATADIR/wgt-root"
REMAPTABLE="$DATADIR/remap-table.tsv"
REMAPLOCK="$RUNDIR/remap.lock"
REMAPPID="$DATADIR/remap-watcher.pid"

GUARDPID="$DATADIR/guard.pid"
GUARDLOCK="$RUNDIR/guard.lock"
GUARDBEAT="$DATADIR/guard.beat"
# v8.9.374: written by js/adhan-screen.js just before it exits at the end of an alarm adhan, so the guard does not
# start the launcher again and put it back in front.
EXITMARK="/tmp/apl-launcher-exit"
GUARDSTATE="$DATADIR/guard-events.log"
GUARDOFF="$DATADIR/guard.disabled"
GUARDUNITDIR="${APL_GUARD_UNITDIR:-/opt/usr/home/owner/.config/systemd/user}"
GUARDUNIT="$GUARDUNITDIR/apl-guard.service"
GUARDWATCH="/opt/usr/home/owner/APL/apl-guard-watch.sh"
AIRPLAYOFF="$DATADIR/airplay-off.enabled"
# Set only when OUR pkgcmd -D succeeded: uninstall and status key the restore to it,
# so we never re-activate an AirPlay that Samsung or the owner disabled for another reason.
AIRPLAYWEDIS="$DATADIR/airplay.we-disabled"

FALLBACK_URLS="https://radio.xecod.com/station/quran-cairo https://backup.qurango.net/radio/tarateel"
PIPELINE_TOTAL=6
# A late wake after a heavy HDMI/app transition still gets a chance to play.
ALERT_GRACE=600

# Root-side guard shells (keeper, supervisor, remap watcher, alert worker, the
# persistence guard) are tiny sleep loops: protecting them from the OOM killer
# costs the TV almost nothing and stops a memory cleanup from silencing alerts.
# GStreamer/player children must NOT inherit the protection: on a memory-
# constrained TV a protected player makes WebRuntime (the visible launcher) the
# process that gets reclaimed instead. Every player spawn resets its own score.
protect_oom() { echo -1000 > /proc/self/oom_score_adj 2>/dev/null || true; }
OOM_RESET='echo 0 > /proc/self/oom_score_adj 2>/dev/null; '
# Direct player spawns (no sh -c wrapper): reset the inherited -1000 in a subshell
# that then execs the player, so the protected worker's score stays its own.
oom_child() { echo 0 > /proc/self/oom_score_adj 2>/dev/null; exec "$@"; }

log_msg() {
    if [ -f "$LOGFILE" ]; then
        sz=$(wc -c < "$LOGFILE" 2>/dev/null || echo 0)
        case "$sz" in ''|*[!0-9]*) sz=0 ;; esac
        if [ "$sz" -gt 32768 ]; then
            tail -n 80 "$LOGFILE" > "$LOGFILE.tmp" 2>/dev/null && mv "$LOGFILE.tmp" "$LOGFILE" 2>/dev/null
        fi
    fi
    printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S' 2>/dev/null || echo '--')" "$1" >> "$LOGFILE" 2>/dev/null
}

alive() {
    [ -n "$1" ] && kill -0 "$1" 2>/dev/null
}

running_pid() {
    if [ -f "$PIDFILE" ]; then
        pid=$(cat "$PIDFILE" 2>/dev/null)
        if alive "$pid"; then
            echo "$pid"
            return 0
        fi
    fi
    return 1
}

player_bin() {
    if command -v gst-launch-1.0 >/dev/null 2>&1; then echo "gst-launch-1.0"; return 0; fi
    if command -v gst-launch >/dev/null 2>&1; then echo "gst-launch"; return 0; fi
    echo ""
    return 1
}

has_curl() {
    command -v curl >/dev/null 2>&1
}

wanted() { [ -f "$WANTFILE" ]; }
paused() { [ -f "$PAUSEFILE" ]; }

is_hdmi_fg() {
    command -v vconftool >/dev/null 2>&1 || return 1
    for k in memory/appfw/current_fullscreen_appid memory/appfw/current_appid memory/appfw/foreground_appid; do
        v=$(vconftool get "$k" 2>/dev/null)
        case "$v" in ''|*Error*|*error*) continue ;; esac
        case "$v" in
            *tv-viewer*|*tvviewer*|*live-tv*|*live_tv*|*source*) return 0 ;;
        esac
    done
    return 1
}

load_alert_cfg() {
    PRAYER_ALERTS=1
    TASK_ALERTS=1
    PAUSE_RADIO=1
    ALERT_VOL="0.92"
    if [ -f "$ALERTCFG" ]; then
        while IFS='=' read -r k v; do
            case "$k" in
                PRAYER_ALERTS) PRAYER_ALERTS="$v" ;;
                TASK_ALERTS)   TASK_ALERTS="$v" ;;
                PAUSE_RADIO)   PAUSE_RADIO="$v" ;;
                ALERT_VOL)     ALERT_VOL="$v" ;;
            esac
        done < "$ALERTCFG"
    fi
}

# Uninstall cleanup: once the app is gone its root loops must not keep running forever. Conservative on purpose:
# it needs BOTH the deposited daemon source and the cached package folder to be missing, six checks in a row, so a
# transient read failure can never stop a real alert. Any sign of life resets the counter.
GONEFILE="$DATADIR/app-gone.count"
app_uninstalled() {
    if [ -f "$APL_DAEMON_SOURCE" ]; then rm -f "$GONEFILE" 2>/dev/null; return 1; fi
    wr=$(cat "$WGTDIRCACHE" 2>/dev/null)
    if [ -n "$wr" ] && [ -d "$wr" ]; then rm -f "$GONEFILE" 2>/dev/null; return 1; fi
    # v4.17: the first miss is stored as a time and the loop stops only after 30 minutes of continuous
    # absence. The old rule (6 misses in a row) is ~1 minute for the 10 s supervisor, which is shorter than
    # an app update on a slow TV: the keeper and supervisor stopped during the update and never came back.
    now=$(date +%s 2>/dev/null)
    case "$now" in ''|*[!0-9]*) return 1 ;; esac
    first=$(cat "$GONEFILE" 2>/dev/null)
    case "$first" in ''|*[!0-9]*) first=0 ;; esac
    if [ "$first" -lt 1000000000 ] || [ "$first" -gt "$now" ]; then
        echo "$now" > "$GONEFILE" 2>/dev/null
        return 1
    fi
    if [ $((now - first)) -ge 1800 ]; then
        log_msg "the app is gone (daemon source and package folder both missing for 30 min): stopping this loop"
        return 0
    fi
    return 1
}

supervise_needed() {
    app_uninstalled && return 1
    [ -s "$REMAPTABLE" ] && return 0
    if wanted || paused; then return 0; fi
    load_alert_cfg
    if [ "$PRAYER_ALERTS" = "1" ] && [ -s "$PRAYERSCHED" ]; then return 0; fi
    if [ "$TASK_ALERTS" = "1" ] && [ -s "$TASKSCHED" ]; then return 0; fi
    return 1
}

# Unlike the old supervisor, this keeper stays alive while either class of alert
# is enabled even if a schedule was briefly empty during a refresh. It is a root
# process, detached from the WGT WebView, so suspension behind another app cannot
# stop the alert clock. The bridge heartbeat can also recreate it if firmware
# reclaims a background process.
keeper_needed() {
    app_uninstalled && return 1
    [ -s "$REMAPTABLE" ] && return 0
    if wanted || paused; then return 0; fi
    load_alert_cfg
    [ "$PRAYER_ALERTS" = "1" ] || [ "$TASK_ALERTS" = "1" ]
}

# #launch-gate-begin
# v8.9.359: every path that starts another app goes through this gate. The remap supervisor and the
# foreground-transition check used to call app_launcher directly, with no HDMI check, no launcher
# evidence and no cooldown - so a remap rule targeting the launcher could put it over an HDMI picture
# with nothing in the log to say why. One gate, one line per decision.
# v8.9.360: refusals are rate-limited. The remap loop runs every 0.3 s, so a rule refused over an input
# in front would otherwise write about three lines a second and push everything else off the error-log
# screen - the very lines this build exists to produce. Allowed launches are always written.
launch_refused() {
    rmsg="$1"
    # v8.9.366: the loop has to tell a transient refusal from a standing one, and the log line is the
    # one place that already says which it was. The kind is written before the rate limit below, so a
    # refusal that is not printed again still tells the loop what it was.
    rwhy=${rmsg##*why=}
    rwhy=${rwhy%% *}
    printf '%s\n' "$rwhy" > "$DATADIR/launch.kind" 2>/dev/null
    rlast=$(cat "$RUNDIR/launch.refused" 2>/dev/null)
    rnow=$(date +%s 2>/dev/null || echo 0)
    case "$rnow" in ''|*[!0-9]*) rnow=0 ;; esac
    case "$rlast" in
        "$rmsg|"*)
            rts=${rlast##*|}
            case "$rts" in ''|*[!0-9]*) rts=0 ;; esac
            if [ "$rnow" != "0" ] && [ $((rnow - rts)) -lt 60 ]; then return 0; fi
            ;;
    esac
    printf '%s|%s\n' "$rmsg" "$rnow" > "$RUNDIR/launch.refused" 2>/dev/null
    guard_event "$rmsg"
}
# v8.9.360: only the owner releases the lock, and the owner is one attempt, not one process. Both paths
# run inside this daemon, so a pid cannot tell them apart: the token carries the attempt.
# the token is one per attempt: the pid alone cannot tell two attempts inside this daemon apart. The clock
# and the attempt counter make it different even when two calls land in the same tick, and the two attempts
# that can ever hold the lock at once - the one that broke it and the one it replaced - are five seconds
# apart, so their tokens always differ.
launch_token() {
    lseq=$(cat "$DATADIR/launch.seq" 2>/dev/null)
    case "$lseq" in ''|*[!0-9]*) lseq=0 ;; esac
    lseq=$(( lseq + 1 ))
    printf '%s\n' "$lseq" > "$DATADIR/launch.seq" 2>/dev/null || true
    ltup=$(cut -d' ' -f1 /proc/uptime 2>/dev/null | tr -d '.' 2>/dev/null)
    case "$ltup" in ''|*[!0-9]*) ltup=0 ;; esac
    ltnow=$(date +%s 2>/dev/null || echo 0)
    case "$ltnow" in ''|*[!0-9]*) ltnow=0 ;; esac
    printf '%s-%s-%s-%s\n' "$$" "$ltnow" "$ltup" "$lseq"
}
# v8.9.363: the launch itself happens here, with the lock still held. The lock used to be released before
# the caller ran app_launcher, so it serialised decisions, not launches: an attempt that stalled past the
# stale threshold could be replaced and both would launch. Nothing starts an app now until this returns,
# and the lock is released after it.
gate_launch() {
    gl_target="$1"
    gl_kill="$2"
    if [ -n "$gl_kill" ]; then
        ( oom_child /usr/bin/app_launcher -k "$gl_kill" ) >/dev/null 2>&1 || true
    fi
    ( oom_child /usr/bin/app_launcher -s "$gl_target" ) >/dev/null 2>&1 || true
}
# the lock is released only when its whole value is this attempt's token: a pid prefix is not enough,
# because the attempt that broke a stale lock and took it again has the same pid as the one it replaced.
launch_unlock() {
    [ -n "$1" ] || return 0
    lown=$(cat "$DATADIR/launch.lock" 2>/dev/null)
    if [ "$lown" = "$1" ]; then rm -f "$DATADIR/launch.lock" 2>/dev/null; fi
    return 0
}
launch_gate() {
    ltarget="$1"
    lwhy="$2"
    lexpect="$3"
    lfg=$(foreground_app_read 2>/dev/null | cut -c1-40)
    # v8.9.360: one decision at a time. The remap supervisor and the transition check run in parallel,
    # and check-then-act on the cooldown let both of them kill and launch the same app.
    llock="$DATADIR/launch.lock"
    lnow=$(date +%s 2>/dev/null || echo 0)
    case "$lnow" in ''|*[!0-9]*) lnow=0 ;; esac
    ltok=$(launch_token)
    lval="$ltok:$lnow"
    if ! ( set -C; printf '%s\n' "$lval" > "$llock" ) 2>/dev/null; then
        lheld=$(cat "$llock" 2>/dev/null)
        lts=${lheld##*:}
        case "$lheld" in
            '')
                # v8.9.360: an empty lock is the window between creating the file and writing the token
                # into it - never a dead lock. It is left alone for a bounded moment instead of broken.
                lts="wait"
                ;;
        esac
        case "$lts" in
            wait|''|*[!0-9]*)
                ltry=$(cat "$DATADIR/launch.locktry" 2>/dev/null)
                case "$ltry" in ''|*[!0-9]*) ltry=0 ;; esac
                if [ "$lts" = "wait" ]; then
                    # an empty lock is the creation window: leave it alone for one bounded moment, then
                    # break it - a process that died between creating and writing must not block a press
                    # for ever
                    if [ "$ltry" = "0" ] || { [ "$lnow" != "0" ] && [ $((lnow - ltry)) -lt 2 ]; }; then
                        [ "$ltry" = "0" ] && printf '%s\n' "$lnow" > "$DATADIR/launch.locktry" 2>/dev/null
                        launch_refused "launch refused by=$lwhy target=$ltarget why=busy fg=$lfg"
                        return 1
                    fi
                    lts=0
                fi
                if [ "$ltry" != "0" ] && [ "$lnow" != "0" ] && [ $((lnow - ltry)) -lt 2 ]; then
                    launch_refused "launch refused by=$lwhy target=$ltarget why=busy fg=$lfg"
                    return 1
                fi
                printf '%s\n' "$lnow" > "$DATADIR/launch.locktry" 2>/dev/null || true
                lts=0
                ;;
        esac
        # v8.9.363: a lock is broken only when the attempt that wrote it is gone. Age alone is not
        # evidence: an attempt is alive for as long as its launch takes, and the launch now happens
        # inside the lock, so a slow one must not be replaced - the second attempt backs off instead.
        lowner=${lheld%%-*}
        case "$lowner" in ''|*[!0-9]*) lowner="" ;; esac
        # a live owner holds it, but not for ever: a process that died and was never reaped still answers
        # kill -0, so an hour-long lock is treated as dead whatever the pid says.
        lage0=$(( lnow - lts ))
        if [ -n "$lowner" ] && alive "$lowner" && { [ "$lts" = "0" ] || [ "$lage0" -lt 60 ] || [ "$lage0" -lt 0 ]; }; then
            launch_refused "launch refused by=$lwhy target=$ltarget why=busy fg=$lfg"
            return 1
        fi
        lage=$(( lnow - lts ))
        if [ -z "$lowner" ] && [ "$lts" != "0" ] && [ "$lage" -lt 5 ] && [ "$lage" -ge 0 ]; then
            launch_refused "launch refused by=$lwhy target=$ltarget why=busy fg=$lfg"
            return 1
        fi
        # the stale lock is broken and taken again with an exclusive create, never overwritten: two paths
        # that break it in the same tick race for the create, and only one of them gets it.
        rm -f "$llock" 2>/dev/null
        if ! ( set -C; printf '%s\n' "$lval" > "$llock" ) 2>/dev/null; then
            launch_refused "launch refused by=$lwhy target=$ltarget why=busy fg=$lfg"
            return 1
        fi
    fi
    # v8.9.360: the lock is read back after it is taken. If the value in the file is not this attempt's
    # token, another attempt owns it and this one backs off instead of launching beside it.
    lgot=$(cat "$llock" 2>/dev/null)
    if [ "$lgot" != "$lval" ]; then
        launch_refused "launch refused by=$lwhy target=$ltarget why=busy fg=$lfg"
        return 1
    fi
    rm -f "$DATADIR/launch.locktry" 2>/dev/null
    if is_hdmi_fg; then
        launch_refused "launch refused by=$lwhy target=$ltarget why=hdmi-foreground fg=$lfg"
        launch_unlock "$lval"
        return 1
    fi
    # v8.9.360: automatic retries are suppressed, not presses. The remap loop clears last_fg and runs
    # again every 0.3 s, so a rule whose target never comes to the front would relaunch for ever; the
    # same target from the same foreground inside 30 s is that retry. A fresh press - another foreground,
    # or the same one after the window - always goes through, however soon after the last launch.
    rkey="$ltarget|$lfg"
    lretry="fresh"
    rprev=$(cat "$DATADIR/launch.retry" 2>/dev/null)
    rnow=$(date +%s 2>/dev/null || echo 0)
    case "$rnow" in ''|*[!0-9]*) rnow=0 ;; esac
    case "$rprev" in
        "$rkey|"*)
            rts=${rprev##*|}
            case "$rts" in ''|*[!0-9]*) rts=0 ;; esac
            if [ "$rnow" != "0" ] && [ $((rnow - rts)) -lt 30 ]; then
                launch_refused "launch refused by=$lwhy target=$ltarget why=retry fg=$lfg"
                launch_unlock "$lval"
                return 1
            fi
            # v8.9.362: the same target from the same foreground after the window is a fresh decision,
            # not a retry, and the line says so instead of leaving the reader to work it out.
            lretry="after-window"
            ;;
    esac
    # v8.9.361: the caller's match is a reason to ask, not the answer. The loop reads the foreground and
    # the gate decides, and inside that window the TV can move to an input or to another app - the switch
    # that ends with the launcher over an HDMI picture. So the gate takes its own reading right before it
    # launches, acts on that one, and writes it down. An empty verdict means the reader is not there, and
    # that is not evidence of anything, so the launch goes through as it did before.
    lverdict=$(fg_verdict 2>/dev/null)
    case "$lverdict" in
        launch) : ;;
        source)
            launch_refused "launch refused by=$lwhy target=$ltarget why=hdmi-foreground fg=$lfg verdict=$lverdict"
            launch_unlock "$lval"
            return 1
            ;;
        busy:*)
            lseen=${lverdict#busy:}
            if [ -z "$lexpect" ] || [ "$lseen" != "$lexpect" ]; then
                launch_refused "launch refused by=$lwhy target=$ltarget why=foreground-changed fg=$lfg verdict=$lverdict"
                launch_unlock "$lval"
                return 1
            fi
            ;;
        *)
            # v8.9.362: an unreadable foreground is not evidence that nothing is in front. The guard
            # already refuses unknown, and the gate let it through - which is the empty-read case with
            # the picture on HDMI, the one this whole line of work is about. It refuses now, with its
            # own reason, and the user's own press is untouched: a press never passes through the gate.
            launch_refused "launch refused by=$lwhy target=$ltarget why=foreground-unknown fg=$lfg verdict=${lverdict:-none}"
            launch_unlock "$lval"
            return 1
            ;;
    esac
    # v8.9.360: the retry record goes down before the launch, not after. A launch that takes longer than
    # the lock's five seconds must not be startable a second time by the other path.
    printf '%s|%s\n' "$rkey" "$rnow" > "$DATADIR/launch.retry" 2>/dev/null
    guard_event "launch by=$lwhy target=$ltarget fg=$lfg verdict=$lverdict retry=$lretry"
    # v8.9.363: the app is started here, under the lock, and the lock is released only after the start
    # returns. The caller no longer launches; it only logs and does its own follow-up.
    gate_launch "$ltarget" "$lexpect"
    launch_unlock "$lval"
    return 0
}
# #launch-gate-end

# #remap-loop-begin
remap_loop() {
    protect_oom
    echo $$ > "$REMAPPID"
    # v8.9.361: a rule is a line with a source and a target, and "none" is a disabled rule, not a rule.
    # The old count took comments-only files, one-field lines and "none" rows as rules.
    lrules=$(awk '/^[ \t]*#/ { next } NF >= 2 && $1 != "" && $2 != "" && $2 != "none" { n++ } END { print n + 0 }' "$REMAPTABLE" 2>/dev/null)
    case "$lrules" in ''|*[!0-9]*) lrules=0 ;; esac
    [ -s "$REMAPTABLE" ] || lrules=0
    log_msg "remap supervisor started pid=$$ rules=$lrules"
    last_fg=""
    # v8.9.366: whether a foreground has been seen yet. The first read after the daemon starts is the
    # baseline, not a press: the guard restarts the daemon whenever it dies, and with last_fg empty the
    # first pass used to match a rule and launch with nobody pressing anything - once per restart, for
    # as long as the TV sat on a mapped app.
    lbase=0
    while [ -s "$REMAPTABLE" ] && ! app_uninstalled; do
        fg=$(vconftool get memory/appfw/current_fullscreen_appid 2>/dev/null)
        case "$fg" in
            ''|*Error*|*error*)
                fg=$(vconftool get memory/appfw/foreground_appid 2>/dev/null)
                ;;
        esac
        # v8.9.364: a launch that worked ends with the target in front. The retry record only means
        # something while the target has not come to the front since the press, so it goes the moment the
        # target appears - a later press is a new decision, never a retry.
        if [ -n "$fg" ] && [ -f "$DATADIR/launch.retry" ]; then
            lrt=$(cut -d'|' -f1 "$DATADIR/launch.retry" 2>/dev/null)
            if [ -n "$lrt" ] && [ "$fg" = "$lrt" ]; then rm -f "$DATADIR/launch.retry" 2>/dev/null; fi
        fi
        case "$fg" in
            ''|*Error*|*error*) ;;
            "$last_fg") ;;
            *APLMusalla*|*APLauncher*)
                last_fg="$fg"
                lbase=1
                ;;
            *)
                lprev="$last_fg"
                last_fg="$fg"
                if [ "$lbase" = "0" ]; then
                    # v8.9.366: first foreground since the daemon started - the baseline, never a press.
                    lbase=1
                else
                # v8.9.360: exact match, the same rule the foreground-transition check uses. The old
                # bidirectional substring test let a rule for one app match another whose id contains it.
                target=$(awk -v app="$fg" '$1 != "" && $2 != "" && $1 == app { print $2; exit }' "$REMAPTABLE" 2>/dev/null)
                if [ -n "$target" ] && [ "$target" != "none" ] && [ "$target" != "$fg" ]; then
                    rm -f "$DATADIR/launch.kind" 2>/dev/null
                    if launch_gate "$target" remap "$fg"; then
                        log_msg "remap intercepted $fg -> launching $target"
                        case "$target" in APLMusalla|APLMusalla.Home) launch_note ;; esac
                        sleep 1
                        # v8.9.364: the marker stays set. The rule has fired for this foreground; it asks
                        # again only when the foreground changes away and back, which is what a press does.
                    else
                        # v8.9.364: a refusal is remembered for this foreground too. Clearing the marker
                        # here (v8.9.360) made the loop ask again every 0.3 s, so a rule fired on its own
                        # once the window passed, with no press behind it. The loop now stays quiet until
                        # the foreground changes away and back - a new press - and the owner's ruling is
                        # that a rule is press-driven: a fresh press always works, a rule never fires alone.
                        #
                        # v8.9.366: except when the refusal was transient - the lock was busy, or the
                        # foreground could not be read. That is not a decision about this foreground, so
                        # the state goes back to what it was and the next press goes through normally.
                        case "$(cat "$DATADIR/launch.kind" 2>/dev/null)" in
                            busy|foreground-unknown) last_fg="$lprev" ;;
                            *) : ;;
                        esac
                    fi
                fi
                fi
                ;;
        esac
        busybox usleep 300000 2>/dev/null || usleep 300000 2>/dev/null || sleep 0.3 2>/dev/null || sleep 1
    done
    rm -f "$REMAPPID"
    rmdir "$REMAPLOCK" 2>/dev/null || true
    log_msg "remap supervisor stopped (no rules)"
    exit 0
}
# #remap-loop-end

start_remap_watcher() {
    [ -s "$REMAPTABLE" ] || return 0
    rp=$(cat "$REMAPPID" 2>/dev/null)
    if [ -n "$rp" ] && alive "$rp"; then return 0; fi
    rm -rf "$REMAPLOCK" 2>/dev/null
    daemon_spawn _remap_watcher
    rp=$!
    echo "$rp" > "$REMAPPID" 2>/dev/null || true
    return 0
}

keeper_alive() {
    kp=$(cat "$KEEPERPID" 2>/dev/null)
    alive "$kp"
}

# A child that already exited is a zombie until this shell reaps it: kill -0 still
# succeeds on it, so aliveness alone cannot see an instantly-dead route.
proc_gone() {
    [ -n "$1" ] || return 0
    kill -0 "$1" 2>/dev/null || return 0
    gline=$(cat "/proc/$1/stat" 2>/dev/null) || return 0
    gafter=${gline#*)}
    set -- $gafter
    [ "$1" = "Z" ]
}

group_has_player() {
    grp="$1"
    [ -n "$grp" ] || return 1
    for st in /proc/[0-9]*/stat; do
        [ -r "$st" ] || continue
        line=$(cat "$st" 2>/dev/null) || continue
        after=${line#*)}
        set -- $after
        pgrp="$3"
        if [ "$pgrp" = "$grp" ]; then
            case "$line" in
                *gst-launch*|*ffplay*|*ffmpeg*|*mpg123*|*paplay*|*aplay*)
                    return 0
                    ;;
            esac
        fi
    done
    alive "$grp"
}

group_bytes() {
    grp="$1"
    total=0
    has_io=0
    for st in /proc/[0-9]*/stat; do
        [ -r "$st" ] || continue
        line=$(cat "$st" 2>/dev/null) || continue
        p=${st#/proc/}
        p=${p%/stat}
        after=${line#*)}
        set -- $after
        if [ "$3" = "$grp" ] && [ -r "/proc/$p/io" ]; then
            has_io=1
            rb=$(awk '/^rchar:/{print $2}' "/proc/$p/io" 2>/dev/null)
            case "$rb" in ''|*[!0-9]*) rb=0 ;; esac
            total=$((total + rb))
        fi
    done
    if [ "$has_io" = "0" ]; then
        echo "-1"
    else
        echo "$total"
    fi
}

kill_group() {
    pid="$1"
    if [ -n "$pid" ]; then
        kill -TERM "-$pid" 2>/dev/null || kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null
        i=0
        while alive "$pid" && [ $i -lt 5 ]; do sleep 1; i=$((i + 1)); done
        if alive "$pid"; then
            kill -KILL "-$pid" 2>/dev/null || kill -KILL -- "-$pid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null
            sleep 1
        fi
    fi
}

kill_player() {
    pid=$(running_pid)
    [ -n "$pid" ] && kill_group "$pid"
    pkill -9 -f 'gst-launch.*(radio|quran|station)' 2>/dev/null || true
    pkill -9 -f 'pacat.*APL' 2>/dev/null || true
    pkill -9 -f 'curl.*(quran-cairo|radiojar)' 2>/dev/null || true
    rm -f "$PIDFILE" "$BYTESFILE" "$STALLFILE" "$PIPEFILE" "$PLAYURLFILE"
}

advance_pipeline() {
    n="$1"; total="$2"
    case "$n" in ''|*[!0-9]*) n=0 ;; esac
    case "$total" in ''|*[!0-9]*|0) total=1 ;; esac
    echo $(( (n + 1) % total )) > "$PIPEFILE" 2>/dev/null
}

# ---------------------------------------------------------------- radio pipelines (Pulse only; strictly no ALSA hijacking)

# v4.18: this TV's Pulse server defaults to u8 mono, so a pipeline that lets pulsesink
# negotiate freely lands on 8-bit mono (owner's probe: sink input "u8 1ch 44100Hz",
# 2026-12-03) - that was the audible "bad quality". Pin every Pulse route to 16-bit
# stereo 44.1k; the server remixes down for the hardware if it must.
PULSECAPS='audio/x-raw,format=S16LE,rate=44100,channels=2'

# v4.18: playbin auto-plugs this TV's OpenMAX audio decoder, which dies on Shoutcast
# MP3 ("general stream error" from omxaudiodec0, owner's probe 2026-12-03) and the
# feature-rank demotion did not move it. The first two routes name a SOFTWARE decoder
# explicitly - whichever the build actually ships, probed once and cached on disk.
pick_decoder() {
    kind="$1"
    dfile="$RUNDIR/dec.$kind"
    if [ -f "$dfile" ]; then
        d=$(cat "$dfile" 2>/dev/null)
        if [ "$d" = "none" ]; then rm -f "$dfile" 2>/dev/null
        elif [ -n "$d" ]; then echo "$d"; return 0; fi
    fi
    ibin=$(command -v gst-inspect-1.0 2>/dev/null || command -v gst-inspect 2>/dev/null)
    if [ -n "$ibin" ]; then
        if [ "$kind" = "aac" ]; then list="faad avdec_aac"; else list="mpg123audiodec avdec_mp3 mad flump3dec"; fi
        for d in $list; do
            if "$ibin" "$d" >/dev/null 2>&1; then
                echo "$d" > "$dfile" 2>/dev/null
                echo "$d"
                return 0
            fi
        done
    fi
    # not cached: gst-inspect may be missing now and found later
    return 1
}

pipe_cmd() {
    bin="$1"; url="$2"; nth="$3"
    pdir=$(find_pulse_dir 2>/dev/null || echo "")
    penv=""
    if [ -n "$pdir" ]; then
        penv="PULSE_RUNTIME_PATH='$pdir' PULSE_SERVER='unix:$pdir/native' PULSE_PROP='media.role=event application.name=APL_Launcher application.id=APLMusalla.Home'"
    fi
    case "$nth" in
        0) dec=$(pick_decoder mp3) || { echo ""; return 0; }
           echo "$penv $bin -q souphttpsrc location='$url' ! mpegaudioparse ! $dec ! audioconvert ! audioresample quality=8 ! $PULSECAPS ! pulsesink" ;;
        1) dec=$(pick_decoder aac) || { echo ""; return 0; }
           echo "$penv $bin -q souphttpsrc location='$url' ! aacparse ! $dec ! audioconvert ! audioresample quality=8 ! $PULSECAPS ! pulsesink" ;;
        2) echo "$penv $bin -q playbin uri='$url' audio-sink='audioconvert ! audioresample quality=8 ! $PULSECAPS ! pulsesink'" ;;
        # Pulse only on every route (never autoaudiosink: it can pick alsasink and
        # hijack the card from the alerts). 2/3 differ in resampler quality, 4 is the
        # unpinned last resort.
        3) echo "$penv $bin -q playbin uri='$url' audio-sink='audioconvert ! audioresample ! $PULSECAPS ! pulsesink'" ;;
        4) echo "$penv $bin -q playbin uri='$url' audio-sink='audioconvert ! audioresample ! pulsesink'" ;;
        # v4.22: the last resort leaves Pulse. On some TVs the HDMI output never reaches the
        # Pulse server, so every pulsesink route dies while HDMI is the output. This runs only
        # after every Pulse route failed, so it cannot take a healthy card from the alerts.
        5) echo "$penv $bin -q playbin uri='$url' audio-sink='autoaudiosink'" ;;
        *) echo "" ;;
    esac
}

snapshot_radio_route() {
    pdir=$(find_pulse_dir 2>/dev/null || echo "")
    {
        echo "AUDIO_SNAPSHOT after-radio-spawn"
        echo "PULSE=${pdir:-none}"
        pulse_stream_summary
    } >> "$LOGFILE" 2>/dev/null
}

route_fail_reason() {
    mark="$1"
    case "$mark" in ''|*[!0-9]*) mark=0 ;; esac
    # the log rotates at 32KB: a marker beyond the current size means a rotated file
    sz=$(wc -c < "$LOGFILE" 2>/dev/null || echo 0)
    [ "$sz" -lt "$mark" ] && mark=0
    t=$(tail -c +$(( mark + 1 )) "$LOGFILE" 2>/dev/null)
    case "$t" in
        *[Tt][Ll][Ss]*|*[Ss][Ss][Ll]*|*certificate*|*gio*) echo "TLS" ;;
        *[Ii][Cc][Yy]*|*icy*) echo "ICY" ;;
        *omx*|*decoder*|*OpenMAX*|*not-negotiated*) echo "decoder" ;;
        *pulse*|*socket*|*Connection\ refused*) echo "socket" ;;
        *) echo "unknown" ;;
    esac
}

# v4.22: the route that played an address is remembered per address, so the next start of a
# station begins on its proven route instead of sweeping from route 0. Addresses carry no
# spaces (valid_url), so the file is "address route" per line.
route_cache_get() {
    cu="$1"
    [ -f "$ROUTECACHEFILE" ] || return 1
    while read -r ru rn; do
        if [ "$ru" = "$cu" ]; then echo "$rn"; return 0; fi
    done < "$ROUTECACHEFILE"
    return 1
}
route_cache_put() {
    pu="$1"; pn="$2"
    ctmp="$ROUTECACHEFILE.tmp"
    grep -vF "$pu " "$ROUTECACHEFILE" 2>/dev/null > "$ctmp"
    echo "$pu $pn" >> "$ctmp"
    mv "$ctmp" "$ROUTECACHEFILE"
}

# v4.23: a learned failure expires after two minutes and every mark for an address is
# dropped when its full sweep fails, so a bad patch of network or a slow start can never
# lock the radio out until reboot (the supervisor alone used to clear these).
BAD_ROUTE_TTL=120
route_known_bad() {
    bu="$1"; bn="$2"
    [ -f "$BADROUTES" ] || return 1
    know=$(date +%s)
    while read -r bu2 bn2 bt; do
        [ "$bu2" = "$bu" ] && [ "$bn2" = "$bn" ] || continue
        case "$bt" in ''|*[!0-9]*) return 1 ;; esac
        [ $((know - bt)) -lt $BAD_ROUTE_TTL ] && return 0
    done < "$BADROUTES"
    return 1
}
route_mark_bad() {
    echo "$1 $2 $(date +%s)" >> "$BADROUTES"
}
route_clear_bad() {
    [ -f "$BADROUTES" ] || return 0
    ctmp="$BADROUTES.tmp"
    grep -vF "$1 " "$BADROUTES" 2>/dev/null > "$ctmp"
    mv "$ctmp" "$BADROUTES"
}

try_url_pipelines() {
    bin="$1"; turl="$2"; start_at="$3"; requrl="$4"
    # v4.23: the non-Pulse last resort (route 5) is NOT part of the rotation - a wrapped
    # sweep or a cached route must never try autoaudiosink before the Pulse routes.
    # A cached route >= 5 wraps to 0, so a learned last resort never pre-empts Pulse.
    order=""
    t=0
    while [ "$t" -lt 5 ]; do
        order="$order $(( (start_at + t) % 5 ))"
        t=$((t + 1))
    done
    order="$order 5"
    for nth in $order; do
        # v4.22: a route that recently failed for this address is skipped, so a flaky early
        # route does not add its seconds to every respawn (v4.23: the mark expires).
        if route_known_bad "$turl" "$nth"; then
            continue
        fi
        cmd=$(pipe_cmd "$bin" "$turl" "$nth")
        if [ -n "$cmd" ]; then
            logmark=$(wc -c < "$LOGFILE" 2>/dev/null || echo 0)
            if command -v setsid >/dev/null 2>&1; then
                setsid sh -c "export PULSE_PROP='media.role=event application.name=APL_Launcher application.id=APLMusalla.Home'; $OOM_RESET$cmd" </dev/null >>"$LOGFILE" 2>&1 3>&- 4>&- 5>&- &
            else
                nohup sh -c "export PULSE_PROP='media.role=event application.name=APL_Launcher application.id=APLMusalla.Home'; $OOM_RESET$cmd" </dev/null >>"$LOGFILE" 2>&1 3>&- 4>&- 5>&- &
            fi
            newpid=$!
            echo "$newpid" > "$PIDFILE"
            # v4.22: no blind 2s wait. An early death is caught at the next 0.2s poll (a
            # dead route fails in well under a second, not five), and the first sighting of
            # our Pulse sink-input declares the route audible (about a second, not 2-5).
            # The non-Pulse last resort has no sink-input to wait for: 1s alive is enough.
            psok=0
            j=0
            while [ "$j" -lt 25 ]; do
                proc_gone "$newpid" && break
                case "$j" in
                    5|10|15|20|24)
                        case "$nth" in
                            0|1|2|3|4) radio_pulse_stream_present && psok=1 ;;
                            *) psok=1 ;;
                        esac
                        [ "$psok" = "1" ] && break
                        ;;
                esac
                busybox usleep 200000 2>/dev/null || usleep 200000 2>/dev/null || sleep 0.2 2>/dev/null || sleep 1
                j=$((j + 1))
            done
            if ! wanted; then
                kill_group "$newpid"
                rm -f "$PIDFILE"
                return 1
            fi
            if [ -n "$requrl" ] && [ "$requrl" != "$(cat "$URLFILE" 2>/dev/null)" ]; then
                log_msg "station changed during spawn; dropping the old stream"
                kill_group "$newpid"
                rm -f "$PIDFILE"
                return 1
            fi
            if [ "$psok" = "1" ] && ! proc_gone "$newpid" && group_has_player "$newpid"; then
                unmute_pulse_streams
                echo "$nth" > "$PIPEFILE"
                echo "$turl" > "$PLAYURLFILE"
                route_cache_put "$turl" "$nth"
                rm -f "$RETRYFILE" "$RETRYAT" "$BYTESFILE" "$STALLFILE" "$BACKOFFLOG"
                log_msg "radio playing pid=$newpid pipe=$nth url=$turl"
                # The process being alive is insufficient evidence of audible
                # output. Capture the actual Pulse sink-input state shortly after.
                ( sleep 3; snapshot_radio_route ) >/dev/null 2>&1 &
                echo "PLAYING $newpid $turl"
                return 0
            fi
            route_mark_bad "$turl" "$nth"
            if proc_gone "$newpid"; then
                log_msg "radio route $nth died at spawn: $(route_fail_reason "$logmark")"
            else
                log_msg "radio route $nth has no sink input ($(route_fail_reason "$logmark")); trying fallback"
            fi
            kill_group "$newpid"
            rm -f "$PIDFILE"
        fi
    done
    # the whole sweep failed: drop this address's marks so the next spawn retries
    # everything (a transient outage must not outlive its own sweep).
    route_clear_bad "$turl"
    return 1
}

spawn_player() {
    if ! mkdir "$SPAWNLOCK" 2>/dev/null; then
        sp=$(cat "$SPAWNLOCK/pid" 2>/dev/null)
        if [ -n "$sp" ] && ! alive "$sp"; then
            rm -rf "$SPAWNLOCK"
            mkdir "$SPAWNLOCK" 2>/dev/null || { echo "BUSY"; return 1; }
        else
            echo "BUSY"
            return 1
        fi
    fi
    echo $$ > "$SPAWNLOCK/pid" 2>/dev/null
    spawn_player_inner "$1"
    rc=$?
    rm -rf "$SPAWNLOCK"
    return $rc
}

spawn_player_inner() {
    url="$1"
    [ -n "$url" ] || url=$(cat "$URLFILE" 2>/dev/null)
    [ -n "$url" ] || { echo "NOURL"; return 1; }
    valid_url "$url" || { echo "BADURL"; return 1; }
    bin=$(player_bin)
    [ -n "$bin" ] || { echo "NOGST"; return 1; }

    start_at=$(route_cache_get "$url")
    case "$start_at" in ''|*[!0-9]*) start_at=$(cat "$PIPEFILE" 2>/dev/null) ;; esac
    case "$start_at" in ''|*[!0-9]*) start_at=0 ;; esac

    if try_url_pipelines "$bin" "$url" "$start_at" "$url"; then
        return 0
    fi

    for fb in $FALLBACK_URLS; do
        [ "$fb" = "$url" ] && continue
        fbstart=$(route_cache_get "$fb")
        case "$fbstart" in ''|*[!0-9]*) fbstart=0 ;; esac
        if try_url_pipelines "$bin" "$fb" "$fbstart" "$url"; then
            # the station's own stream failed and a mirror is playing. URLFILE keeps the
            # requested station (the page rotates its own addresses; the next start tries
            # the chosen one first); the playing address lives in PLAYURLFILE for status.
            log_msg "radio on fallback url $fb (requested $url)"
            return 0
        fi
    done

    rm -f "$PIPEFILE"
    log_msg "radio spawn failed for $url"
    echo "FAILED"
    return 1
}

radio_pulse_stream_present() {
    command -v pactl >/dev/null 2>&1 || return 0
    pdir=$(find_pulse_dir 2>/dev/null || echo "")
    # If the active server cannot be queried, leave GStreamer to report a
    # genuine failure; a missing name alone must not cause a restart loop.
    [ -n "$pdir" ] || return 0
    PULSE_RUNTIME_PATH="$pdir" PULSE_SERVER="unix:$pdir/native" \
        pactl list sink-inputs 2>/dev/null | grep -Eq 'APL Quran Radio|application.name = "APL[ _]Launcher"|application.id = "APLMusalla.Home"'
}

check_radio_health() {
    pid=$(running_pid)
    if [ -z "$pid" ]; then
        return 1
    fi
    if ! group_has_player "$pid"; then
        log_msg "player child exited in group $pid; advancing route"
        advance_pipeline "$(cat "$PIPEFILE" 2>/dev/null)" "$PIPELINE_TOTAL"
        kill_player
        return 1
    fi
    route=$(cat "$PIPEFILE" 2>/dev/null)
    case "$route" in
        0|1|2)
            if ! radio_pulse_stream_present; then
                log_msg "radio Pulse stream vanished; advancing route"
                advance_pipeline "$route" "$PIPELINE_TOTAL"
                kill_player
                return 1
            fi
            ;;
    esac
    repair_pulse_if_due
    b=$(group_bytes "$pid")
    if [ "$b" != "-1" ]; then
        prev=$(cat "$BYTESFILE" 2>/dev/null)
        echo "$b" > "$BYTESFILE"
        if [ -n "$prev" ] && [ "$b" = "$prev" ]; then
            st=$(cat "$STALLFILE" 2>/dev/null)
            case "$st" in ''|*[!0-9]*) st=0 ;; esac
            st=$((st + 1))
            echo "$st" > "$STALLFILE"
            if [ "$st" -ge 2 ]; then
                log_msg "radio stalled ($st checks, bytes=$b), advancing route & restarting"
                advance_pipeline "$(cat "$PIPEFILE" 2>/dev/null)" "$PIPELINE_TOTAL"
                kill_player
                return 1
            fi
        else
            rm -f "$STALLFILE"
        fi
    fi
    return 0
}

# A Samsung TV can keep a Pulse client process alive but revoke its audible
# route when *any* external video app acquires the foreground—not only HDMI.
# Save the raw vconf value because its exact formatting varies by firmware.
foreground_app_read() {
    command -v vconftool >/dev/null 2>&1 || return 1
    for key in memory/appfw/current_fullscreen_appid memory/appfw/current_appid memory/appfw/foreground_appid; do
        value=$(vconftool get "$key" 2>/dev/null)
        case "$value" in ''|*Error*|*error*) continue ;; esac
        printf '%s' "$value" | tr '\r\n' ' '
        return 0
    done
    return 1
}

# v4.9: the supervisor reads the foreground app ONCE per tick (FGSNAP) and every check in that tick reuses it,
# instead of forking vconftool two or three times per tick. Outside the supervisor loop nothing is cached.
foreground_app() {
    if [ "${FGSNAP_SET:-0}" = "1" ]; then
        [ -n "$FGSNAP" ] || return 1
        printf '%s' "$FGSNAP"
        return 0
    fi
    foreground_app_read
}

is_apl_foreground() {
    case "$1" in *APLMusalla*|*APLauncher*|*apl-launcher*) return 0 ;; esac
    return 1
}

# v4.18: only a known external media app makes us yield the radio. The Vetro home screen,
# HDMI/tv-viewer and other system surfaces must NOT stop it (his request, Dec 3: the radio
# keeps playing in the background). Extra substrings can be added on-device, one per line,
# in yield-apps.list under the data dir, without a release.
is_media_app() {
    lc=$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]')
    case "$lc" in
        *youtube*|*tizentube*|*tizenbrew*|*netflix*|*primevideo*|*prime.video*|*aria-video*|*disney*|*appletv*|*apple.tv*|*plex*|*shahid*|*crunchyroll*|*twitch*|*stremio*|*spotify*|*iptv*|*tvplus*|*tv.plus*|*kodi*|*vlc*|*hbo*|*applemusic*|*apple.music*) return 0 ;;
    esac
    if [ -f "$DATADIR/yield-apps.list" ]; then
        while IFS= read -r pat; do
            case "$pat" in ''|'#'*) continue ;; esac
            pl=$(printf '%s' "$pat" | tr '[:upper:]' '[:lower:]')
            case "$lc" in *"$pl"*) return 0 ;; esac
        done < "$DATADIR/yield-apps.list"
    fi
    return 1
}

audio_snapshot() {
    tag="$1"
    {
        printf '%s AUDIO_SNAPSHOT %s\n' "$(date '+%H:%M:%S' 2>/dev/null || echo '--')" "$tag"
        printf 'FOREGROUND=%s\n' "$(foreground_app 2>/dev/null || echo unavailable)"
        printf 'RADIO wanted=%s paused=%s pid=%s pipe=%s\n' \
            "$(wanted && echo yes || echo no)" "$(paused && echo yes || echo no)" \
            "$(running_pid 2>/dev/null || echo none)" "$(cat "$PIPEFILE" 2>/dev/null || echo none)"
        pulse_stream_summary
    } >> "$LOGFILE" 2>/dev/null
}

rebind_radio_after_foreground_change() {
    # Let the TV finish its output/device change before creating a new event
    # stream. Recreating the client is required because an uncork/move does not
    # revive a stream attached to the previous foreground audio session.
    sleep 2
    repair_pulse_streams
    check_all_schedules
    if wanted && ! paused && [ ! -d "$ALERTLOCK" ]; then
        rm -f "$PIPEFILE"
        kill_player >/dev/null 2>&1
        spawn_player "$(cat "$URLFILE" 2>/dev/null)" >/dev/null 2>&1
        repair_pulse_streams
    fi
}

check_foreground_transition() {
    APL_FG_REBOUND=0
    now_fg=$(foreground_app 2>/dev/null || echo "")
    [ -n "$now_fg" ] || return 0
    # v8.9.369: rules belong to the remap loop alone. This path also ran the remap table, with its own
    # idea of when a press had happened, and every defect in the last three builds came out of the two
    # paths disagreeing: a launch at daemon start with no press, and a refusal that was remembered on one
    # path and not the other. One path does one job. If the remap watcher dies, rules stop until the
    # guard restarts it, which is the same restart that keeps this daemon alive.
    prev_fg=$(cat "$FOREGROUNDFILE" 2>/dev/null)
    [ "$now_fg" = "$prev_fg" ] && return 0
    printf '%s\n' "$now_fg" > "$FOREGROUNDFILE" 2>/dev/null
    # First observation merely establishes the baseline. The next external app
    # change does the actual recovery.
    [ -n "$prev_fg" ] || return 0
    if is_apl_foreground "$now_fg"; then
        log_msg "foreground returned to launcher"
        [ -f "$YIELDFILE" ] && log_msg "yield marker cleared on launcher return"
        rm -f "$YIELDFILE"
        repair_pulse_streams
        return 0
    fi
    # v4.18: yield only to a known external media app, and make the yield sticky through a
    # marker the supervisor respects (a plain kill never was: the supervisor respawns a wanted
    # player within seconds). The marker clears on the next foreground change off the media app,
    # so the radio comes back on its own when the user leaves YouTube & co.
    if is_media_app "$now_fg"; then
        if wanted; then
            log_msg "media app in foreground ($now_fg); yielding audio to prevent conflicts"
            : > "$YIELDFILE"
            kill_player >/dev/null 2>&1
        fi
    else
        rm -f "$YIELDFILE"
    fi
}

# Detect transition into HDMI (org.tizen.tv-viewer) or explicit HDMI recovery nudge
check_hdmi_transition() {
    prev_hdmi=$(cat "$HDMIFILE" 2>/dev/null)
    [ -z "$prev_hdmi" ] && prev_hdmi="0"
    now_hdmi="0"
    if is_hdmi_fg; then
        now_hdmi="1"
    fi
    nudge="0"
    if [ -f "$HDMINUDGE" ]; then
        rm -f "$HDMINUDGE"
        nudge="1"
    fi
    echo "$now_hdmi" > "$HDMIFILE"

    # Entered HDMI just now (or explicit switchSource nudge): wait for AVOC hardware
    # audio routing to settle, unmute streams, and re-bind radio cleanly onto post-HDMI mixer
    if { [ "$now_hdmi" = "1" ] && [ "$prev_hdmi" = "0" ]; } || [ "$nudge" = "1" ]; then
        if [ "${APL_FG_REBOUND:-0}" = "1" ]; then
            log_msg "HDMI transition already recovered by foreground watcher"
        else
            log_msg "HDMI transition detected (now=$now_hdmi nudge=$nudge) — settling audio route"
            rebind_radio_after_foreground_change
        fi
    elif [ "$now_hdmi" = "0" ] && [ "$prev_hdmi" = "1" ]; then
        log_msg "Returned from HDMI — verifying audio route"
        unmute_pulse_streams
    fi
}

# ---------------------------------------------------------------- prayer & task alerts

find_wgt_root() {
    if [ -f "$WGTDIRCACHE" ]; then
        cached=$(cat "$WGTDIRCACHE" 2>/dev/null)
        if [ -n "$cached" ] && { [ -f "$cached/sounds/prayer/isha.wav" ] || [ -f "$cached/sounds/prayer/isha.mp3" ]; }; then
            echo "$cached"
            return 0
        fi
    fi
    for d in \
        "$DATADIR" \
        "/opt/usr/home/owner/apps_rw/APLMusalla/res/wgt" \
        "/opt/usr/home/owner/apps_rw/APLMusalla.Home/res/wgt" \
        "/home/owner/apps_rw/APLMusalla/res/wgt" \
        "/home/owner/apps_rw/APLMusalla.Home/res/wgt" \
        "/opt/usr/apps/APLMusalla/res/wgt" \
        "/opt/usr/apps/APLMusalla.Home/res/wgt" \
        "/usr/apps/APLMusalla/res/wgt" \
        "/usr/apps/APLMusalla.Home/res/wgt" \
        "/opt/usr/apps/APLMusalla" \
        "/opt/usr/apps/APLMusalla.Home" \
        "/opt/usr/home/owner/apps_rw/APLMusalla" \
        "/opt/usr/home/owner/apps_rw/APLMusalla.Home" \
        "/home/owner/apps_rw/APLMusalla" \
        "/home/owner/apps_rw/APLMusalla.Home" \
        "/home/owner/share/APLMusalla" \
        "/home/owner/share/APLMusalla.Home"
    do
        if [ -f "$d/sounds/prayer/isha.wav" ] || [ -f "$d/sounds/prayer/isha.mp3" ]; then
            echo "$d" > "$WGTDIRCACHE" 2>/dev/null
            echo "$d"
            return 0
        fi
    done
    found=$(find /opt /usr /home -maxdepth 14 -name "isha.wav" 2>/dev/null | grep -v "$DATADIR" | head -n 1)
    [ -n "$found" ] || found=$(find /opt /usr /home -maxdepth 14 -name "isha.wav" 2>/dev/null | grep -v "$DATADIR" | head -n 1)
    if [ -n "$found" ]; then
        root=${found%/sounds/prayer/isha.*}
        echo "$root" > "$WGTDIRCACHE" 2>/dev/null
        echo "$root"
        return 0
    fi
    echo ""
    return 1
}

find_real_wgt_root() {
    if [ -f "$WGTDIRCACHE" ]; then
        cached=$(cat "$WGTDIRCACHE" 2>/dev/null)
        if [ -n "$cached" ] && [ -f "$cached/sounds/prayer/isha.wav" ]; then
            echo "$cached"
            return 0
        fi
    fi
    for d in \
        "/opt/usr/home/owner/apps_rw/APLMusalla/res/wgt" \
        "/opt/usr/home/owner/apps_rw/APLMusalla.Home/res/wgt" \
        "/home/owner/apps_rw/APLMusalla/res/wgt" \
        "/home/owner/apps_rw/APLMusalla.Home/res/wgt" \
        "/opt/usr/apps/APLMusalla/res/wgt" \
        "/opt/usr/apps/APLMusalla.Home/res/wgt" \
        "/usr/apps/APLMusalla/res/wgt" \
        "/usr/apps/APLMusalla.Home/res/wgt" \
        "/opt/usr/apps/APLMusalla" \
        "/opt/usr/apps/APLMusalla.Home" \
        "/opt/usr/home/owner/apps_rw/APLMusalla" \
        "/opt/usr/home/owner/apps_rw/APLMusalla.Home" \
        "/home/owner/apps_rw/APLMusalla" \
        "/home/owner/apps_rw/APLMusalla.Home" \
        "/home/owner/share/APLMusalla" \
        "/home/owner/share/APLMusalla.Home"
    do
        if [ -f "$d/sounds/prayer/isha.wav" ]; then
            echo "$d" > "$WGTDIRCACHE" 2>/dev/null
            echo "$d"
            return 0
        fi
    done
    found=$(find /opt /usr /home -maxdepth 14 -path "*/sounds/prayer/isha.wav" 2>/dev/null | grep -v "$DATADIR" | head -n 1)
    if [ -n "$found" ]; then
        root="${found%/sounds/prayer/isha.wav}"
        echo "$root" > "$WGTDIRCACHE" 2>/dev/null
        echo "$root"
        return 0
    fi
    echo ""
    return 1
}

find_sound_file() {
    key="$1"
    case "$key" in
        fajr|dhuhr|asr|maghrib|isha)
            for ext in wav mp3; do
                rel="sounds/prayer/$key.$ext"
                if [ -f "$DATADIR/$rel" ]; then echo "$DATADIR/$rel"; return 0; fi
                root=$(find_wgt_root)
                if [ -n "$root" ] && [ -f "$root/$rel" ]; then echo "$root/$rel"; return 0; fi
            done
            ;;
        ramadan-cannon|cannon)
            rel="sounds/ramadan-cannon.wav"
            # v4.12: the place that worked last time is tried first - the slow filesystem search below
            # took about 7 s on a real TV, and it ran twice per cannon (worker + player).
            cache="$DATADIR/cannon.path"
            cp=$(cat "$cache" 2>/dev/null)
            if [ -n "$cp" ] && [ -f "$cp" ]; then echo "$cp"; return 0; fi
            found=""
            if [ -f "$DATADIR/$rel" ]; then found="$DATADIR/$rel"; fi
            if [ -z "$found" ]; then
                root=$(find_wgt_root)
                if [ -n "$root" ] && [ -f "$root/$rel" ]; then found="$root/$rel"; fi
            fi
            # v4.11: the exact package folder the launcher wrote down, then the real package folders, then a search by name
            if [ -z "$found" ]; then
                root=$(cat "$DATADIR/wgt-root" 2>/dev/null)
                if [ -n "$root" ] && [ -f "$root/$rel" ]; then found="$root/$rel"; fi
            fi
            if [ -z "$found" ]; then
                root=$(find_real_wgt_root)
                if [ -n "$root" ] && [ -f "$root/$rel" ]; then found="$root/$rel"; fi
            fi
            if [ -z "$found" ]; then
                f=$(find /opt /usr /home -maxdepth 14 -name ramadan-cannon.wav -path "*/sounds/*" 2>/dev/null | grep -v "$DATADIR" | head -n 1)
                if [ -n "$f" ] && [ -f "$f" ]; then found="$f"; fi
            fi
            if [ -n "$found" ]; then echo "$found" > "$cache" 2>/dev/null; echo "$found"; return 0; fi
            ;;
        task)
            rel="sounds/task-alert.wav"
            if [ -f "$DATADIR/$rel" ]; then echo "$DATADIR/$rel"; return 0; fi
            root=$(find_wgt_root)
            if [ -n "$root" ] && [ -f "$root/$rel" ]; then echo "$root/$rel"; return 0; fi
            ;;
        *)
            for ext in wav mp3; do
                rel="sounds/prayer/isha.$ext"
                if [ -f "$DATADIR/$rel" ]; then echo "$DATADIR/$rel"; return 0; fi
                root=$(find_wgt_root)
                if [ -n "$root" ] && [ -f "$root/$rel" ]; then echo "$root/$rel"; return 0; fi
            done
            ;;
    esac
    echo ""
    return 1
}

run_single_alert_cmd() {
    cmd="$1"
    attempt="$LOGFILE.alert.$$"
    rm -f "$attempt"
    if command -v setsid >/dev/null 2>&1; then
        setsid sh -c "export PULSE_PROP='media.role=event application.name=APL_Launcher application.id=APLMusalla.Home'; ${OOM_RESET}exec $cmd" </dev/null >>"$attempt" 2>&1 &
    else
        sh -c "export PULSE_PROP='media.role=event application.name=APL_Launcher application.id=APLMusalla.Home'; ${OOM_RESET}exec $cmd" </dev/null >>"$attempt" 2>&1 &
    fi
    apid=$!
    # ALERTPID belongs to the worker. Keeping the two PIDs separate prevents a
    # second scheduled event from racing in while the worker is between routes.
    echo "$apid" > "$ALERTPLAYPID"
    ( sleep 1; repair_pulse_streams; sleep 2; repair_pulse_streams ) >/dev/null 2>&1 &
    ( sleep 28; if kill -0 "$apid" 2>/dev/null; then kill -TERM "-$apid" 2>/dev/null || kill -TERM "$apid" 2>/dev/null; fi ) >/dev/null 2>&1 &
    wd=$!
    wait "$apid" 2>/dev/null
    rc=$?
    kill "$wd" 2>/dev/null
    cat "$attempt" >> "$LOGFILE" 2>/dev/null
    if grep -Eqi 'ERROR:|Failed to|doesn.t want to preroll|Connection terminated|GStreamer-CRITICAL' "$attempt" 2>/dev/null; then
        rc=1
    fi
    rm -f "$attempt" "$ALERTPLAYPID"
    return "$rc"
}

play_pulse_sample() {
    wav="$1"
    pdir=$(find_pulse_dir_fast 2>/dev/null || echo "")
    pick_timeout
    [ -n "$pdir" ] && [ -f "$wav" ] || return 1
    sample="apl-alert-$$"
    penv="PULSE_RUNTIME_PATH='$pdir' PULSE_SERVER='unix:$pdir/native'"
    # Unmute and set default sink volume if possible
    sink=$(PULSE_RUNTIME_PATH="$pdir" PULSE_SERVER="unix:$pdir/native" $PTMO pactl get-default-sink 2>/dev/null)
    [ -n "$sink" ] || sink=$(PULSE_RUNTIME_PATH="$pdir" PULSE_SERVER="unix:$pdir/native" $PTMO pactl info 2>/dev/null | awk -F': ' '/Default Sink:/{print $2; exit}')
    if [ -n "$sink" ]; then
        sh -c "$penv $PTMO pactl set-sink-mute '$sink' 0" >/dev/null 2>&1 || true
        sh -c "$penv $PTMO pactl set-sink-volume '$sink' 100%" >/dev/null 2>&1 || true
    fi
    # v4.17: record where the sound is going. "pactl play-sample" exits 0 even when the stream is dropped
    # or goes to an output nobody listens to, so the log must say which sink, its state and its volume.
    log_msg "alert route=pulse-sample default_sink=${sink:-none} sinks=$(sh -c "$penv $PTMO pactl list short sinks" 2>/dev/null | awk '{printf "%s=%s ", $2, $NF}')"
    # Stream ids that exist before ours starts. A stream of ours is any id that was not in this list, so another
    # app's stream ending (the radio) can never hide it, and it cannot be mistaken for ours.
    ids_before=" $(sh -c "$penv $PTMO pactl list short sink-inputs" 2>/dev/null | awk '{printf "%s ", $1}')"
    sh -c "$penv $PTMO pactl upload-sample '$wav' '$sample'" >>"$LOGFILE" 2>&1 || return 1
    if [ -n "$sink" ]; then
        sh -c "$penv $PTMO pactl play-sample '$sample' '$sink'" >>"$LOGFILE" 2>&1 || sh -c "$penv $PTMO pactl play-sample '$sample'" >>"$LOGFILE" 2>&1 || {
            sh -c "$penv pactl remove-sample '$sample'" >/dev/null 2>&1
            return 1
        }
    else
        sh -c "$penv $PTMO pactl play-sample '$sample'" >>"$LOGFILE" 2>&1 || {
            sh -c "$penv pactl remove-sample '$sample'" >/dev/null 2>&1
            return 1
        }
    fi
    # v4.17: a success exit is not proof that a stream exists. Look for a NEW sink input every 200 ms for up to
    # 1.6 s (8 looks): the first one seen means it is playing, and the route is done at once. Only when no new
    # stream ever showed, and the sample's own name is not in the full listing either, is the route treated as
    # silent and the next one tried. A sound is never started a second time while there is any sign of the first.
    seen=""
    n=0
    while [ "$n" -lt 8 ]; do
        n=$((n + 1))
        for sid in $(sh -c "$penv $PTMO pactl list short sink-inputs" 2>/dev/null | awk '{print $1}'); do
            case "$ids_before" in *" $sid "*) ;; *) seen="$sid"; break ;; esac
        done
        [ -n "$seen" ] && break
        busybox usleep 200000 2>/dev/null || usleep 200000 2>/dev/null || sleep 0.2 2>/dev/null || sleep 1
    done
    if [ -z "$seen" ] && sh -c "$penv $PTMO pactl list sink-inputs" 2>/dev/null | grep -q "$sample"; then seen="by-name"; fi
    if [ -z "$seen" ]; then
        log_msg "alert route=pulse-sample produced no stream in 1.6 s (no new sink input, sample name not listed); trying the next route"
        sh -c "$penv pactl remove-sample '$sample'" >/dev/null 2>&1 || true
        return 1
    fi
    log_msg "alert route=pulse-sample stream up (sink input $seen) sink=${sink:-default}"
    # v4.12: wait for the whole sound from the real PCM rate (16-bit mono 22050 Hz = 44100 bytes a second):
    # the cannon is 7.7 s, so it waits 8 s now (v4.11 waited 10), the adhan after it starts ~2 s sooner.
    bytes=$(wc -c < "$wav" 2>/dev/null | tr -dc '0-9'); [ -n "$bytes" ] || bytes=0
    secs=$((bytes / 44100 + 1)); [ "$secs" -lt 6 ] && secs=6; [ "$secs" -gt 25 ] && secs=25
    sleep "$secs"
    sh -c "$penv pactl remove-sample '$sample'" >/dev/null 2>&1 || true
    return 0
}

play_file_blocking() {
    sfile="$1"; vol="$2"
    bin=$(player_bin)
    [ -z "$vol" ] && vol="0.92"
    pdir=$(find_pulse_dir 2>/dev/null || echo "")

    if [ -n "$bin" ]; then
        # Prefer the verified Pulse server for the bundled PCM chime. Direct
        # ALSA is busy on this TV and GStreamer PulseSink is terminated.
        # v4.5: a prayer key plays its own adhan PCM wav (the TV cannot decode
        # MP3 in the background); anything else keeps the task chime.
        wav=""
        case "$key" in
            fajr|dhuhr|asr|maghrib|isha)
                wav="$DATADIR/sounds/prayer/$key.wav"
                if [ ! -f "$wav" ]; then
                    wroot=$(find_real_wgt_root)
                    if [ -n "$wroot" ] && [ -f "$wroot/sounds/prayer/$key.wav" ]; then wav="$wroot/sounds/prayer/$key.wav"; else wav=""; fi
                fi
                ;;
            ramadan-cannon|cannon)
                # v4.12: the worker already found the file and passes it in $sfile - use it instead of
                # searching the whole filesystem a second time (that second search cost ~7 s on the TV).
                # A lookup only runs when nothing usable was passed. NEVER the task chime for the cannon:
                # if the file cannot be found, say so in the log and stay silent instead of playing the wrong sound.
                if [ -n "$sfile" ] && [ -f "$sfile" ]; then
                    wav="$sfile"
                else
                    wav="$(find_sound_file ramadan-cannon)"
                fi
                if [ -z "$wav" ] || [ ! -f "$wav" ]; then
                    log_msg "cannon wav NOT FOUND (DATADIR=$DATADIR wgt-root=$(cat "$DATADIR/wgt-root" 2>/dev/null))"
                    return 1
                fi
                log_msg "cannon wav: $wav ($(wc -c < "$wav" 2>/dev/null) bytes)"
                ;;
        esac
        if [ -z "$wav" ]; then
            wav="$DATADIR/sounds/task-alert.wav"
            [ -f "$wav" ] || wav="$(find_sound_file task)"
        fi
        if [ -n "$wav" ] && [ -f "$wav" ] && play_pulse_sample "$wav"; then
            log_msg "alert Pulse sample completed key=$key file=$wav"
            return 0
        fi
        if [ -n "$sfile" ] && [ -f "$sfile" ]; then
            uri="file://$sfile"
            # event is a standard PulseAudio role (unlike "notification"). On TV
            # firmware it is the closest system-event path for mixing over a video;
            # direct ALSA remains the fallback if no live Pulse server exists.
            if [ -n "$pdir" ]; then
                modes="pulse_notif pulse_plain alsasink alsasink_def default auto"
            else
                modes="alsasink alsasink_def default auto pulse_plain"
            fi
            for mode in $modes; do
                case "$mode" in
                    alsasink)     cmd="$bin -q playbin uri='$uri' volume=$vol audio-sink=alsasink" ;;
                    alsasink_def) cmd="$bin -q playbin uri='$uri' volume=$vol audio-sink='alsasink device=default'" ;;
                    default)      cmd="$bin -q playbin uri='$uri' volume=$vol" ;;
                    auto)         cmd="$bin -q playbin uri='$uri' volume=$vol audio-sink=autoaudiosink" ;;
                    pulse_notif)
                        cmd="env PULSE_RUNTIME_PATH='$pdir' PULSE_SERVER='unix:$pdir/native' PULSE_PROP='media.role=event application.name=APL_Launcher application.id=APLMusalla.Home' $bin -q playbin uri='$uri' volume=$vol audio-sink='audioconvert ! audioresample ! $PULSECAPS ! pulsesink stream-properties=\"props,media.role=event,media.name=APL Alert,application.name=APL Launcher,application.id=APLMusalla.Home\"'"
                        ;;
                    pulse_plain)
                        if [ -n "$pdir" ]; then
                            cmd="env PULSE_RUNTIME_PATH='$pdir' PULSE_SERVER='unix:$pdir/native' PULSE_PROP='media.role=event application.name=APL_Launcher application.id=APLMusalla.Home' $bin -q playbin uri='$uri' volume=$vol audio-sink='audioconvert ! audioresample ! $PULSECAPS ! pulsesink'"
                        else
                            cmd="$bin -q playbin uri='$uri' volume=$vol audio-sink='audioconvert ! audioresample ! $PULSECAPS ! pulsesink'"
                        fi
                        ;;
                esac
                if run_single_alert_cmd "$cmd"; then
                    log_msg "alert route=$mode completed key=$key"
                    repair_pulse_streams
                    return 0
                fi
            done
        fi
        # The TV's OMX MP3 decoder can fail with caps/buffer errors. The bundled
        # PCM task chime bypasses it and remains an audible prayer-time fallback.
        wav="$DATADIR/sounds/task-alert.wav"
        [ -f "$wav" ] || wav="$(find_sound_file task)"
        if [ -n "$wav" ] && [ -f "$wav" ]; then
            if command -v aplay >/dev/null 2>&1 && run_single_alert_cmd "aplay -q '$wav'"; then
                log_msg "alert PCM fallback completed key=$key via=aplay"
                return 0
            fi
            for wsink in "alsasink" "alsasink device=default" "autoaudiosink"; do
                if run_single_alert_cmd "$bin -q playbin uri='file://$wav' volume=$vol audio-sink='$wsink'"; then
                    log_msg "alert PCM fallback completed key=$key sink=$wsink"
                    return 0
                fi
            done
        fi
        # Synthesized chime fallback if the packaged audio file was unavailable.
        for sink in "pulsesink" "alsasink" "alsasink device=default" "autoaudiosink"; do
            ( oom_child $bin -q audiotestsrc wave=sine freq=880 num-buffers=18 volume=0.35 ! audioconvert ! audioresample ! $PULSECAPS ! $sink ) >/dev/null 2>&1 && {
                ( oom_child $bin -q audiotestsrc wave=sine freq=660 num-buffers=22 volume=0.35 ! audioconvert ! audioresample ! $PULSECAPS ! $sink ) >/dev/null 2>&1
                return 0
            }
        done
    fi
    if [ -n "$sfile" ] && command -v aplay >/dev/null 2>&1; then
        ( oom_child aplay -q "$sfile" ) >/dev/null 2>&1 && return 0
    fi
    if [ -n "$sfile" ] && command -v paplay >/dev/null 2>&1; then
        if [ -n "$pdir" ]; then
            ( export PULSE_RUNTIME_PATH="$pdir" PULSE_SERVER="unix:$pdir/native" PULSE_PROP="media.role=event application.name=APL_Launcher application.id=APLMusalla.Home"; oom_child paplay "$sfile" ) >/dev/null 2>&1 && return 0
        else
            ( export PULSE_PROP="media.role=event application.name=APL_Launcher application.id=APLMusalla.Home"; oom_child paplay "$sfile" ) >/dev/null 2>&1 && return 0
        fi
    fi
    return 1
}
cleanup_alert_worker() {
    rm -f "$ALERTPID" "$ALERTPLAYPID"
    rmdir "$ALERTLOCK" 2>/dev/null || rm -rf "$ALERTLOCK"
}

# v8.9.319: one line of what the screen looked like at an alert, written by the process that is running
# in the background - not by the app, which is exactly the thing that may be suspended. Read-only: three
# vconftool reads and two looks at the process table, nothing changed. Kept short, newest last.
ALERTPROBE="$DATADIR/alert-probe.log"
alert_probe() {
    stage="$1"; key="$2"
    f1=$(vconftool get memory/appfw/current_fullscreen_appid 2>/dev/null)
    f2=$(vconftool get memory/appfw/current_appid 2>/dev/null)
    f3=$(vconftool get memory/appfw/foreground_appid 2>/dev/null)
    kp=$(cat "$GUARDPID" 2>/dev/null); [ -n "$kp" ] && alive "$kp" && kp=1 || kp=0
    lu=0; app_ui_alive && lu=1
    printf '%s src=daemon stage=%s key=%s fullscreen=%s current=%s foreground=%s keeper=%s launcher=%s\n' \
        "$(date +%s)" "$stage" "${key:-}" "${f1:-}" "${f2:-}" "${f3:-}" "$kp" "$lu" >> "$ALERTPROBE" 2>/dev/null
    # newest last, at most 40 lines
    tail -n 40 "$ALERTPROBE" > "$ALERTPROBE.tmp" 2>/dev/null && mv "$ALERTPROBE.tmp" "$ALERTPROBE" 2>/dev/null
}

run_alert_worker() {
    key="$1"; vol="$2"; pause_rad="$3"
    if ! mkdir "$ALERTLOCK" 2>/dev/null; then
        ap=$(cat "$ALERTPID" 2>/dev/null)
        if alive "$ap"; then exit 0; fi
        rm -rf "$ALERTLOCK"
        mkdir "$ALERTLOCK" 2>/dev/null || exit 0
    fi
    protect_oom
    echo $$ > "$ALERTPID"
    trap 'cleanup_alert_worker; exit 1' HUP INT TERM
    load_alert_cfg
    alert_probe before "$key"
    ( sleep 8; alert_probe after "$key" ) >/dev/null 2>&1 &
    [ -z "$vol" ] && vol="$ALERT_VOL"
    [ -z "$pause_rad" ] && pause_rad="$PAUSE_RADIO"

    did_pause=0
    if [ "$pause_rad" = "1" ] && wanted && ! paused; then
        : > "$PAUSEFILE"
        kill_player >/dev/null 2>&1
        did_pause=1
        sleep 1
    fi

    if [ "$key" = "maghrib_ramadan" ]; then
        cfile=$(find_sound_file "ramadan-cannon")
        if [ -n "$cfile" ] && [ -f "$cfile" ]; then
            log_msg "playing Ramadan cannon before Maghrib Adhan: $cfile"
            # v4.10: play_file_blocking picks its wav from $key. While the key was still "maghrib_ramadan" it matched no
            # case and fell back to the task chime, so the cannon was never heard (the task alert sounded instead).
            key="ramadan-cannon"
            play_file_blocking "$cfile" "$vol"
            sleep 1
        fi
        key="maghrib"
    fi

    sfile=$(find_sound_file "$key")
    log_msg "playing alert key=$key file=${sfile:-tone} paused_radio=$did_pause"
    played=0
    if play_file_blocking "$sfile" "$vol"; then
        played=1
    elif [ "$did_pause" = "0" ] && [ -n "$(running_pid)" ]; then
        # Single-open ALSA cards are yielded as a final fallback. This is reached
        # only after event-role Pulse and direct routes were already tried.
        : > "$PAUSEFILE"
        kill_player >/dev/null 2>&1
        did_pause=1
        sleep 1
        play_file_blocking "$sfile" "$vol" && played=1
    fi
    repair_pulse_streams
    [ "$played" = "1" ] && log_msg "alert completed key=$key" || log_msg "alert playback failed key=$key"

    if [ "$did_pause" = "1" ]; then
        rm -f "$PAUSEFILE"
        # a media app in front (YIELDED) is treated like paused: do not bring the radio back over it
        if wanted && [ ! -f "$YIELDFILE" ]; then
            spawn_player "$(cat "$URLFILE" 2>/dev/null)" >/dev/null 2>&1
        fi
    elif wanted && [ -z "$(running_pid)" ] && [ ! -f "$YIELDFILE" ]; then
        # play was pressed during the alert (do_start deferred to here)
        log_msg "starting the radio deferred by this alert"
        spawn_player "$(cat "$URLFILE" 2>/dev/null)" >/dev/null 2>&1
    fi
    cleanup_alert_worker
    trap - HUP INT TERM
    exit 0
}

# v4.13: a test that must play a few seconds later, while another app is in front. The wait happens here, in the
# root process, because the launcher's own timer stops when the launcher goes behind another app.
run_alert_later() {
    secs="$1"; key="$2"; vol="$3"; pause_rad="$4"
    case "$secs" in ''|*[!0-9]*) secs=8 ;; esac
    [ "$secs" -gt 120 ] && secs=120
    log_msg "delayed test alert key=$key in ${secs}s"
    sleep "$secs"
    run_alert_worker "$key" "$vol" "$pause_rad"
}

trigger_alert_later() {
    daemon_spawn _alert_later "$1" "$2" "$3" "$4"
    echo "SCHEDULED $2 in $1"
}

trigger_alert_bg() {
    key="$1"; vol="$2"; pause_rad="$3"
    daemon_spawn _alert_worker "$key" "$vol" "$pause_rad"
    echo "ALERTING $key"
}

already_fired() {
    [ -f "$FIREDFILE" ] && grep -Fqx "$1" "$FIREDFILE" 2>/dev/null
}

mark_fired() {
    stamp="$1"; kind="$2"
    echo "$stamp" >> "$FIREDFILE" 2>/dev/null
    if [ -f "$FIREDFILE" ]; then
        tail -n 200 "$FIREDFILE" > "$FIREDFILE.tmp" 2>/dev/null && mv "$FIREDFILE.tmp" "$FIREDFILE" 2>/dev/null
    fi
    if [ "$kind" = "prayer" ]; then
        echo "$stamp" > "$LASTPRAYER" 2>/dev/null
    else
        echo "$stamp" > "$LASTTASK" 2>/dev/null
    fi
}

check_schedule_file() {
    sfile="$1"; expected_kind="$2"; now_ts="$3"
    [ -s "$sfile" ] || return 0
    while IFS='	' read -r ts stamp kind skey; do
        case "$ts" in ''|*[!0-9]*) continue ;; esac
        diff=$((now_ts - ts))
        if [ "$diff" -ge 0 ] && [ "$diff" -le "$ALERT_GRACE" ]; then
            if ! already_fired "$stamp"; then
                mark_fired "$stamp" "$expected_kind"
                log_msg "scheduled $expected_kind alert due: $stamp (delta=${diff}s)"
                trigger_alert_bg "${skey:-$expected_kind}" "$ALERT_VOL" "$PAUSE_RADIO" >/dev/null 2>&1
                return 2
            fi
        fi
    done < "$sfile"
    return 0
}

check_all_schedules() {
    # Wait if an alert is currently playing so simultaneous prayer + task alerts play sequentially
    if [ -d "$ALERTLOCK" ]; then
        ap=$(cat "$ALERTPID" 2>/dev/null)
        if alive "$ap"; then return 0; fi
        # A process reclaimed by firmware must never leave alerts permanently locked.
        cleanup_alert_worker
    fi
    load_alert_cfg
    now_ts=$(date +%s 2>/dev/null)
    case "$now_ts" in ''|*[!0-9]*) return 0 ;; esac
    if [ "$PRAYER_ALERTS" = "1" ]; then
        check_schedule_file "$PRAYERSCHED" "prayer" "$now_ts"
        [ $? -eq 2 ] && return 0
    fi
    if [ "$TASK_ALERTS" = "1" ]; then
        check_schedule_file "$TASKSCHED" "task" "$now_ts"
    fi
}

# ---------------------------------------------------------------- supervisor

supervise_loop() {
    protect_oom
    echo $$ > "$SUPFILE"
    log_msg "supervisor v$DAEMON_VER started pid=$$"
    rm -f "$BADROUTES"
    sup_tick=0
    while supervise_needed; do
        FGSNAP_SET=0
        FGSNAP=$(foreground_app_read 2>/dev/null)
        FGSNAP_SET=1
        if [ -z "$FG_LOGGED" ]; then
            FG_LOGGED=1
            if [ -n "$FGSNAP" ]; then log_msg "foreground read OK: $FGSNAP"; else log_msg "foreground read EMPTY (no vconftool/appid?): yield rule cannot work"; fi
        fi
        check_all_schedules
        check_foreground_transition
        check_hdmi_transition

        sup_tick=$((sup_tick + 1))
        if [ "$sup_tick" -ge 2 ]; then
            sup_tick=0
            if wanted && ! paused && [ ! -d "$ALERTLOCK" ] && [ ! -f "$YIELDFILE" ]; then
                if ! check_radio_health; then
                    waitfor=$(cat "$RETRYFILE" 2>/dev/null)
                    case "$waitfor" in ''|*[!0-9]*) waitfor=2 ;; esac
                    # a time gate, not a sleep: this loop also watches alerts, the
                    # foreground and HDMI, so it must never stall for minutes
                    now_s=$(date +%s 2>/dev/null || echo 0)
                    last_s=$(cat "$RETRYAT" 2>/dev/null)
                    case "$last_s" in ''|*[!0-9]*) last_s=0 ;; esac
                    if [ $((now_s - last_s)) -ge "$waitfor" ]; then
                        echo "$now_s" > "$RETRYAT"
                        spawn_player "$(cat "$URLFILE" 2>/dev/null)" >/dev/null 2>&1
                        waitfor=$((waitfor * 2))
                        [ "$waitfor" -gt 300 ] && waitfor=300
                        echo "$waitfor" > "$RETRYFILE"
                        if [ "$waitfor" -ge 60 ] && [ ! -f "$BACKOFFLOG" ]; then
                            log_msg "radio unreachable: retrying every ${waitfor}s"
                            : > "$BACKOFFLOG"
                        fi
                    fi
                else
                    rm -f "$RETRYFILE" "$RETRYAT" "$BACKOFFLOG"
                fi
            fi
        fi
        sleep 5
    done
    log_msg "supervisor exiting cleanly (nothing to watch)"
    rm -f "$SUPFILE"
    rmdir "$LOCKDIR" 2>/dev/null
    exit 0
}

start_supervisor() {
    supervise_needed || return 0
    if mkdir "$LOCKDIR" 2>/dev/null; then
        :
    else
        sp=$(cat "$SUPFILE" 2>/dev/null)
        if alive "$sp"; then return 0; fi
        rm -rf "$LOCKDIR"
        mkdir "$LOCKDIR" 2>/dev/null || return 0
    fi
    daemon_spawn _supervise
    sleep 1
    return 0
}

keeper_loop() {
    protect_oom
    echo $$ > "$KEEPERPID"
    log_msg "alert keeper v$DAEMON_VER started pid=$$"
    while keeper_needed; do
        date +%s > "$KEEPERBEAT" 2>/dev/null || true
        # tick is idempotent: it repairs the sink, reaps a stale alert lock and
        # recreates the schedule supervisor if the OS reclaimed it.
        daemon_pipe tick >/dev/null 2>&1 || true
        # the guard must outlive anything: re-arm it from the keeper as well, not
        # only from the page-driven tick, so it comes back with the launcher closed
        guard_alive 2>/dev/null || start_guard 2>/dev/null || true
        sleep 60
    done
    log_msg "alert keeper stopped (all alerts disabled)"
    rm -f "$KEEPERPID" "$KEEPERBEAT"
    rmdir "$KEEPERLOCK" 2>/dev/null || true
    exit 0
}

start_keeper() {
    keeper_needed || return 0
    if mkdir "$KEEPERLOCK" 2>/dev/null; then
        :
    else
        if keeper_alive; then return 0; fi
        rm -rf "$KEEPERLOCK"
        mkdir "$KEEPERLOCK" 2>/dev/null || return 0
    fi
    daemon_spawn _keeper
    kp=$!
    echo "$kp" > "$KEEPERPID" 2>/dev/null || true
    return 0
}

# ---------------------------------------------------------------- persistence guard
# A tiny root loop the user asked for ("the guard must stay and never close when
# the system cleans memory"): it re-spawns the alert keeper, restarts the bridge
# service (headless: the screen never changes) and brings the launcher UI back
# ONLY when no intended app is in the foreground. It never pulls the screen away
# from YouTube, HDMI, live TV or any other app the user opened: in that case it
# only records the death, because alerts already fire from this root side.
guard_event() {
    printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S' 2>/dev/null)" "$1" >> "$GUARDSTATE" 2>/dev/null || return 0
    sz=$(wc -l < "$GUARDSTATE" 2>/dev/null || echo 0)
    case "$sz" in ''|*[!0-9]*) sz=0 ;; esac
    if [ "$sz" -gt 60 ]; then
        tail -n 40 "$GUARDSTATE" > "$GUARDSTATE.tmp" 2>/dev/null && mv "$GUARDSTATE.tmp" "$GUARDSTATE" 2>/dev/null
    fi
}

# Log an event only when its dedup key changed since the last one, so a launcher
# left dead under another foreground app does not rewrite the log every 20 s.
# Rate-limited guard logging: one event per continuous outage (the once-file marks
# it), and one recovery event when the watched process is seen alive again.
guard_mark_bad() {
    # Dedup by the exact message: a repeated state logs once, a CHANGED state logs again.
    [ "$(cat "$RUNDIR/guard.once.$1" 2>/dev/null)" = "$2" ] && return 0
    printf '%s' "$2" > "$RUNDIR/guard.once.$1" 2>/dev/null
    guard_event "$2"
}
guard_mark_ok() {
    if [ -f "$RUNDIR/guard.once.$1" ]; then
        rm -f "$RUNDIR/guard.once.$1" 2>/dev/null
        [ -n "$2" ] && guard_event "$2"
    fi
}

app_proc_alive() {
    # Bridge service only: the nodejs runtime can carry the id anywhere down its
    # command line, so a loose args match is right here. The launcher UI must NOT
    # use this (see app_ui_alive).
    # v8.9.376: `-eo args` is not on every firmware, and on the owner's 1722 the service's line does not carry the id at
    # all. Both plain forms are tried before this answers "no", so one unsupported option is not read as a dead service.
    ps -eo args 2>/dev/null | grep -v grep | grep -q "$1" && return 0
    ps -ef 2>/dev/null | grep -v grep | grep -q "$1" && return 0
    ps 2>/dev/null | grep -v grep | grep -q "$1" && return 0
    return 1
}

# v8.9.376 (owner, 30 Dec 2026): the bridge writes the time it last answered to this file (app/bridge/service.js). The
# guard reads it before deciding the service is dead, so a firmware whose process line does not name the service can no
# longer produce a start/kill loop every 20 s - the loop is what made the root calls come back empty at the prayer time.
# v8.9.376 (review, رعد): the bridge writes its beat where the APP can write - its own apps_rw folder - and this guard
# used to read a path under $DATADIR that the bridge never writes. Both of the bridge's own paths are read here, and the
# newest of them is the one that counts.
BRIDGEBEAT="/opt/usr/home/owner/apps_rw/APLMusalla/bridge.beat"
BRIDGEBEAT_ALT="/tmp/apl-bridge.beat"
# The newest of the two beats the bridge writes, or nothing at all. One function so a restart can ask whether the beat is
# newer than the attempt it made, not merely whether some beat exists (review, رعد).
# v8.9.376 (review, رعد): a beat file is evidence only when it is the service's own file. Any app can write
# /tmp/apl-bridge.beat with a fresh time, and the guard would then call a dead bridge alive and never restart it - no
# adhan. The file's owner is checked (the app's uid 5001, or root), and /tmp is a fallback for the case where the
# service's own folder does not exist at all - it is never the first answer.
beat_owned() {
    [ -f "$1" ] || return 1
    buid=$(stat -c %u "$1" 2>/dev/null)
    if [ -z "$buid" ]; then
        # v8.9.377 (review, Muse 2): no stat on this firmware. The effective owner is root here, and the service's file is
        # owned by 5001 - so -O would call a live bridge dead and bring the loop back. Without an owner to read, only the
        # service's own folder counts as evidence, and /tmp does not: liveness is kept and the spoofing door stays shut.
        case "$1" in "$BRIDGEBEAT") [ -f "$1" ]; return $? ;; *) return 1 ;; esac
    fi
    [ "$buid" = "0" ] && return 0
    [ "$buid" = "5001" ] && return 0
    return 1
}
bridge_beat_newest() {
    bb=""
    for bf in "$BRIDGEBEAT" "$BRIDGEBEAT_ALT"; do
        beat_owned "$bf" || continue
        bv=$(cat "$bf" 2>/dev/null)
        case "$bv" in ''|*[!0-9]*) continue ;; esac
        if [ -z "$bb" ]; then bb="$bv"; elif [ "$bv" -gt "$bb" ]; then bb="$bv"; fi
    done
    printf '%s' "$bb"
}
# v8.9.376 (design, main): the restart decision is not the same question as the screen. A beat older than 35 s means
# the service is not answering (two missed 15 s beats), and the guard acts on that; the screen keeps the 180 s window so
# a slow box is never called dead on the TV. Both read the same file.
bridge_beat_fresh() {
    bb=$(bridge_beat_newest)
    [ -n "$bb" ] || return 1
    bn=$(date +%s 2>/dev/null)
    case "$bn" in ''|*[!0-9]*) return 1 ;; esac
    [ $((bn - bb)) -lt 35 ]
}
# The question the guard asks before restarting: a fresh beat is life; a process that exists and has never beaten is
# left alone (this firmware may not write the file); anything else is dead or hung.
bridge_alive_fast() {
    bridge_beat_fresh && return 0
    if app_proc_alive "APLMusalla.Bridge"; then
        bb=$(bridge_beat_newest)
        [ -z "$bb" ] && return 0
        return 1
    fi
    return 1
}
bridge_beat_alive() {
    bb=$(bridge_beat_newest)
    [ -n "$bb" ] || return 1
    bn=$(date +%s 2>/dev/null)
    case "$bn" in ''|*[!0-9]*) return 1 ;; esac
    # v8.9.376 (review, رعد): the beat is written once a minute and the box runs at load 11, so a 90 s window left 30 s of
    # slack and one late tick read as dead. Three beats of slack: 180 s.
    [ $((bn - bb)) -lt 180 ]
}
# The service is there when the process table says so OR when it answered in the last 90 s.
bridge_alive() {
    app_proc_alive "APLMusalla.Bridge" && return 0
    bridge_beat_alive
}
# Even a genuine miss may not restart faster than this: a service needs a few seconds to register, and starting it again
# while it is coming up kills it (v8.9.376).
bridge_cooled() {
    bt=$(cat "$DATADIR/bridge.tryat" 2>/dev/null)
    case "$bt" in ''|*[!0-9]*) return 1 ;; esac
    bn=$(date +%s 2>/dev/null)
    case "$bn" in ''|*[!0-9]*) return 1 ;; esac
    [ $((bn - bt)) -lt 45 ]
}

app_ui_alive() {
    # The launcher UI process, matched by its executable path only. The alert-player
    # wrappers carry "application.id=APLMusalla.Home" in their PULSE_PROP string, and
    # a loose args match would mistake a playing alert for a living UI app.
    ps -eo args 2>/dev/null | grep -v grep | grep -Eq '(^|/)APLMusalla[.]Home([[:space:]]|$)'
}

# AirPlay keep-off (opt-in): pkgcmd -D deactivates the package without
# uninstalling it, amd then refuses to launch it, and pkgcmd -A brings it back.
# Samsung can silently re-activate the preload at boot, so the guard re-applies
# the deactivate whenever it finds an AirPlay process alive again.
airplay_pids() {
    ps -eo pid,args 2>/dev/null | grep -E 'airplay-app|airplay-service|airplayd|AirPlayWebApp' | grep -v grep | awk '{print $1}'
}

airplay_deactivate_pkgs() {
    command -v pkgcmd >/dev/null 2>&1 || return 0
    pkgcmd -D -t tpk -n com.samsung.tv.airplay-app --global >/dev/null 2>&1; rc1=$?
    pkgcmd -D -t wgt -n NRi6kdBYJ0 --global >/dev/null 2>&1; rc2=$?
    # The tpk is the actual AirPlay service: its success alone sets the marker. The
    # web-app widget is best-effort (absent on some models, where its command fails).
    if [ "$rc1" = 0 ]; then
        : > "$AIRPLAYWEDIS" 2>/dev/null
    else
        guard_mark_bad airplay "airplay-disable-failed rc=$rc1/$rc2"
    fi
    if [ "$rc2" = 0 ]; then guard_mark_ok airplayw; else guard_mark_bad airplayw "airplay-widget-disable-failed rc=$rc2"; fi
}

# v8.9.323: whether the launcher's process is there, written down the moment it changes. The guard already
# looks at the process table every pass, so this costs one read of a one-character file. It answers the
# question a start that shows nothing cannot: did the app process appear at all?
launcher_transition() {
    lu=0; app_ui_alive && lu=1
    prev=$(cat "$DATADIR/launcher.state" 2>/dev/null)
    case "$prev" in 0|1) ;; *) prev="" ;; esac
    if [ "$prev" != "$lu" ]; then
        if [ "$lu" = "1" ]; then
            log_msg "launcher-appeared pid=$(ps -eo pid,args 2>/dev/null | grep -v grep | grep -E '(^|/)APLMusalla[.]Home([[:space:]]|$)' | head -n 1 | awk '{print $1}')"
        else
            log_msg "launcher-gone"
        fi
        echo "$lu" > "$DATADIR/launcher.state" 2>/dev/null
    fi
}

# v8.9.356: the state the start decision actually needs. v8.9.355 asked launcher.state, which only said
# "the process was there" - so a launcher that was alive BEHIND an HDMI picture and then died still got
# started, and that is the flicker he sees (his 26 Dec log: gone fg=vetrotvapp.app, then relaunched
# fg=com.samsung.tv.csfs). This file says "the last foreground read was our launcher and the process was
# alive", written on every guard pass. A missing file is NOT evidence: no file, no start.
launcher_front_write() {
    lf=0
    if app_ui_alive; then
        lfr=$(foreground_app_read 2>/dev/null)
        case "$lfr" in
            *APLMusalla*|*APLauncher*|*apl-launcher*)
                lf=1
                [ "$(cat "$DATADIR/launcher.front" 2>/dev/null)" = "1" ] || guard_event "launcher-front fg=$lfr"
                ;;
        esac
    fi
    printf '%s' "$lf" > "$DATADIR/launcher.front" 2>/dev/null
    if [ "$lf" = "1" ]; then
        f2=$(cat "$DATADIR/launcher.front2" 2>/dev/null)
        case "$f2" in ''|*[!0-9]*) f2=0 ;; esac
        f2=$((f2 + 1))
        if [ "$f2" -ge 2 ]; then
            f2=2
            rm -f "$DATADIR/launcher.tryat" 2>/dev/null
        fi
        printf '%s' "$f2" > "$DATADIR/launcher.front2" 2>/dev/null
    else
        printf '0' > "$DATADIR/launcher.front2" 2>/dev/null
    fi
}

# v8.9.356: one start per two minutes, written when the start is ATTEMPTED (a failed start counts too).
# v8.9.374: the launcher exits on purpose at the end of an alarm adhan when this firmware has no hide()
# (js/adhan-screen.js hideOrExit writes $EXITMARK just before exit()). Relaunching it then is what put the launcher
# back in front with a second startup sound, so the guard holds while that marker is fresh and lets it expire after 5 min.
launcher_exit_intended() {
    xe=$(cat "$EXITMARK" 2>/dev/null)
    case "$xe" in ''|*[!0-9]*) return 1 ;; esac
    xn=$(date +%s 2>/dev/null)
    case "$xn" in ''|*[!0-9]*) return 1 ;; esac
    [ $((xn - xe)) -lt 300 ]
}

launch_cooled() {
    lt=$(cat "$DATADIR/launcher.tryat" 2>/dev/null)
    case "$lt" in ''|*[!0-9]*) lt=0 ;; esac
    [ "$lt" = "0" ] && return 1
    ln=$(date +%s 2>/dev/null)
    case "$ln" in ''|*[!0-9]*) return 1 ;; esac
    [ $((ln - lt)) -lt 120 ] && return 0
    return 1
}

launch_note() {
    date +%s > "$DATADIR/launcher.tryat" 2>/dev/null || true
}

# v8.9.356: the second read, from EVERY key and taken as a verdict, never as a licence to start. A key
# that names a source stops it, a key that names an app that is not ours stops it, and no key at all is
# "unknown" - which also stops it.
fg_verdict() {
    command -v vconftool >/dev/null 2>&1 || { printf 'unknown'; return 0; }
    seen=0
    for k in memory/appfw/current_fullscreen_appid memory/appfw/current_appid memory/appfw/foreground_appid; do
        v=$(vconftool get "$k" 2>/dev/null)
        case "$v" in ''|*Error*|*error*) continue ;; esac
        seen=$((seen + 1))
        case "$v" in
            *tv-viewer*|*tvviewer*|*live-tv*|*live_tv*|*source*) printf 'source'; return 0 ;;
            *APLMusalla*|*APLauncher*|*apl-launcher*) : ;;
            *csfs*|*home.sidebar*|*coba.newhome*|*home.media*) : ;;
            *) printf 'busy:%s' "$v"; return 0 ;;
        esac
    done
    [ "$seen" = 0 ] && { printf 'unknown'; return 0; }
    printf 'launch'
}

# v8.9.356: the whole launcher decision, in one place. Order matters and it is the ruling: the state
# written before the death first, then the cooldown, then the input, then the foreground read, then the
# second read from every key, as a stop condition only.
guard_launcher_check() {
    if app_ui_alive; then
        guard_mark_ok launcher "launcher-recovered"
        return 0
    fi
    # v8.9.374: an exit the launcher chose (the end of an alarm adhan on a firmware without hide()) is not a death to
    # repair. Starting it again here is what made one adhan produce three startup sounds.
    if launcher_exit_intended; then
        guard_mark_bad launcher "launcher-held why=intentional-exit"
        return 0
    fi
    # #guard-launcher-begin
    lfront=$(cat "$DATADIR/launcher.front" 2>/dev/null)
    if [ "$lfront" != "1" ]; then
        # Two different facts, two different lines: 0 means the guard saw the launcher and it was not in
        # front when it died; anything else (missing or unreadable) means it has no evidence at all.
        case "$lfront" in
            0) guard_mark_bad launcher "launcher-held why=not-front-before-death" ;;
            *) guard_mark_bad launcher "launcher-held why=front-unknown" ;;
        esac
    elif launch_cooled; then
        guard_mark_bad launcher "launcher-held why=cooldown"
    elif is_hdmi_fg; then
        guard_mark_bad launcher "launcher-held why=hdmi-foreground fg=$(foreground_app_read 2>/dev/null)"
    else
        fg=$(foreground_app_read 2>/dev/null)
        case "$fg" in
            ''|*Error*|*error*)
                guard_mark_bad launcher "launcher-held why=fg-unknown"
                ;;
            *APLMusalla*|*APLauncher*|*apl-launcher*|*csfs*|*home.sidebar*|*coba.newhome*|*home.media*)
                sleep 3
                if is_hdmi_fg; then
                    guard_mark_bad launcher "launcher-held why=hdmi-foreground"
                else
                    v2=$(fg_verdict)
                    case "$v2" in
                        source)
                            guard_mark_bad launcher "launcher-held why=hdmi-foreground"
                            ;;
                        unknown)
                            guard_mark_bad launcher "launcher-held why=fg-unknown"
                            ;;
                        busy:*)
                            guard_mark_bad launcher "launcher-held why=foreground-busy fg=${v2#busy:}"
                            ;;
                        *)
                            guard_mark_bad launcher "launcher-args-before-start $(ps -eo pid,args 2>/dev/null | grep -v grep | grep -i aplmusalla | head -n 3 | tr '\n' ' ' | cut -c1-200)"
                            launch_note
                            ( oom_child app_launcher -s APLMusalla.Home ) >/dev/null 2>&1 || true
                            guard_mark_bad launcher "launcher-relaunched fg=${fg:-none}"
                            guard_event "launch by=guard target=APLMusalla.Home fg=$(printf '%s' "${fg:-none}" | cut -c1-40)"
                            ;;
                    esac
                fi
                ;;
            *)
                guard_mark_bad launcher "launcher-held why=foreground-busy fg=$fg"
                ;;
        esac
    fi
    # #guard-launcher-end
    return 0
}


guard_check() {
    [ -f "$GUARDOFF" ] && return 1
    launcher_transition
    if [ -f "$AIRPLAYOFF" ]; then
        apids=$(airplay_pids)
        if [ -n "$apids" ]; then
            airplay_deactivate_pkgs
            pkgcmd -k -n com.samsung.tv.airplay-app >/dev/null 2>&1 || true
            for p in $apids; do kill "$p" 2>/dev/null; done
            log_msg "guard: AirPlay found running (pids: $apids); packages re-deactivated and processes killed"
            guard_mark_bad airplay "airplay-redisabled why=found-running"
        else
            # Every ~5 minutes (15 passes x 20 s) re-assert the deactivate, so a
            # preload Samsung silently re-activated at boot is turned off even
            # before any AirPlay process starts. pkgcmd is too heavy for every pass.
            ap_n=$(cat "$RUNDIR/airplay.n" 2>/dev/null || echo 0)
            case "$ap_n" in ''|*[!0-9]*) ap_n=0 ;; esac
            ap_n=$((ap_n + 1))
            if [ "$ap_n" -ge 15 ]; then
                ap_n=0
                airplay_deactivate_pkgs
            fi
            echo "$ap_n" > "$RUNDIR/airplay.n" 2>/dev/null
        fi
    fi
    if keeper_needed && ! keeper_alive; then
        guard_mark_bad keeper "keeper-respawned why=missing"
        start_keeper
    else
        guard_mark_ok keeper "keeper-back"
    fi
    if bridge_alive_fast; then
        guard_mark_ok bridge "bridge-back"
    elif bridge_cooled; then
        # v8.9.376: a start that is younger than the cooldown has not had its chance yet. Restarting it now is what
        # killed the bridge on the owner's screen every 20 s, and with it the root call it was carrying.
        guard_mark_bad bridge "bridge-held why=cooldown"
    else
        date +%s > "$DATADIR/bridge.tryat" 2>/dev/null || true
        guard_event "launch by=bridge-restart target=APLMusalla.Bridge fg=$(foreground_app_read 2>/dev/null | cut -c1-40)"
        ( oom_child app_launcher -s APLMusalla.Bridge ) >/dev/null 2>&1 || true
        guard_mark_bad bridge "bridge-restarted why=missing"
    fi
    # v8.9.356: the decision lives in guard_launcher_check; the state it reads is written right after,
    # so the pass that sees the death still reads what the last living pass wrote.
    guard_launcher_check
    launcher_front_write
    return 0
}

guard_loop() {
    [ -f "$GUARDOFF" ] && exit 0
    protect_oom
    echo $$ > "$GUARDPID"
    log_msg "persistence guard v$DAEMON_VER started pid=$$"
    guard_event "guard-started pid=$$"
    while [ ! -f "$GUARDOFF" ] && ! app_uninstalled; do
        date +%s > "$GUARDBEAT" 2>/dev/null || true
        guard_check
        # v8.9.376 (design): 15 s, so a dead bridge is seen inside one beat and comes back in under a minute
        sleep 15
    done
    guard_event "guard-stopped"
    rm -f "$GUARDPID" "$GUARDBEAT"
    rmdir "$GUARDLOCK" 2>/dev/null || true
    log_msg "persistence guard stopped"
    exit 0
}

guard_alive() {
    gp=$(cat "$GUARDPID" 2>/dev/null)
    alive "$gp"
}

start_guard() {
    [ -f "$GUARDOFF" ] && return 0
    app_uninstalled && return 0
    if mkdir "$GUARDLOCK" 2>/dev/null; then
        :
    else
        if guard_alive; then return 0; fi
        rm -rf "$GUARDLOCK"
        mkdir "$GUARDLOCK" 2>/dev/null || return 0
    fi
    daemon_spawn _guard
    gp=$!
    echo "$gp" > "$GUARDPID" 2>/dev/null || true
    return 0
}

# After a TV reboot the APL bridge service (on-boot + auto-restart) re-arms the
# guard through the normal daemon tick. This owner systemd --user unit is a
# second, best-effort belt on models where the user manager starts at boot: it
# asks Vetro's local API to pipe the daemon with guard-arm. It can never undo a
# user uninstall: guard-arm goes through start_guard, which honours $GUARDOFF.
install_boot_unit() {
    ud="$GUARDUNITDIR"
    mkdir -p "$ud/default.target.wants" 2>/dev/null || return 1
    cat > "$GUARDWATCH" <<'APLWATCH'
#!/bin/sh
# Re-arms the APL root persistence guard after a TV reboot: asks Vetro's local
# API to pipe the daemon with guard-arm. Best-effort belt; the APL bridge
# service (on-boot, auto-restart) does the same through its daemon heartbeat.
while :; do
    sleep 60
    ps -eo args 2>/dev/null | grep -v grep | grep -q "apl-daemon _guard" && continue
    cmd='{"cmd":"cat /opt/usr/home/owner/APL/bg-daemon.sh | APL_DAEMON_SOURCE=/opt/usr/home/owner/APL/bg-daemon.sh sh -s -- guard-arm"}'
    if command -v curl >/dev/null 2>&1; then
        curl -s -m 5 -X POST -H "Content-Type: application/json" -d "$cmd" http://127.0.0.1:8099/exec >/dev/null 2>&1
    else
        wget -qO- --post-data "$cmd" --header="Content-Type: application/json" http://127.0.0.1:8099/exec >/dev/null 2>&1
    fi
done
APLWATCH
    chmod 755 "$GUARDWATCH" 2>/dev/null
    cat > "$GUARDUNIT" <<'APLUNIT'
[Unit]
Description=APL persistence guard re-arm
After=default.target

[Service]
Type=simple
ExecStart=/bin/sh -c 'cat /opt/usr/home/owner/APL/apl-guard-watch.sh | sh'
Restart=always
RestartSec=30

[Install]
WantedBy=default.target
APLUNIT
    ln -sf ../apl-guard.service "$ud/default.target.wants/apl-guard.service" 2>/dev/null || true
    chown 5001:5001 "$GUARDWATCH" "$GUARDUNIT" 2>/dev/null || true
    chown -R 5001:5001 "$ud" 2>/dev/null || true
    return 0
}

# v8.9.374: a bridge that is ALIVE but not answering was never restarted by anything. The guard's own restart
# (guard_check, bridge-restart below) only fires when the process is missing, so a hung bridge lived on for ever and
# every prayer fell back to the system alarm, which opens the launcher to play the adhan. This is the command the
# launcher calls (js/background-engine.js revive()) when the bridge does not answer a bounded question.
do_bridge_restart() {
    # v8.9.376: a bridge that answered in the last 90 s is not killed because the process table cannot name it. Only a
    # bridge the launcher says is silent (this command is its answer to "it did not answer") is replaced.
    bt0=$(date +%s 2>/dev/null)
    case "$bt0" in ''|*[!0-9]*) bt0=0 ;; esac
    # v8.9.376 (review, رعد): the kill used to need app_proc_alive, and that is blind on this firmware - so a hung bridge
    # was never killed and the revive could not repair it. The beat is the test now, and the event is written after the
    # kill actually ran, not before it.
    killed=0
    if ! bridge_beat_fresh; then
        if ( oom_child /usr/bin/app_launcher -k APLMusalla.Bridge ) >/dev/null 2>&1; then killed=1; fi
        sleep 1
    fi
    [ "$killed" = "1" ] && guard_event "bridge-killed why=not-answering"
    # one launch account for the guard and the launcher's revive: a start from here counts as a start there too
    date +%s > "$DATADIR/bridge.tryat" 2>/dev/null
    ( oom_child /usr/bin/app_launcher -s APLMusalla.Bridge ) >/dev/null 2>&1 || true
    i=0
    while [ $i -lt 10 ]; do
        # v8.9.376 (review, رعد): success is a process the table names, or a beat NEWER than this attempt. The old check
        # took any beat inside the window, so an old one reported a restart that never happened.
        bbn=$(bridge_beat_newest)
        if app_proc_alive "APLMusalla.Bridge" || { [ -n "$bbn" ] && [ "$bbn" -ge "$bt0" ]; }; then
            guard_event "bridge-restarted why=asked-by-launcher"
            echo "BRIDGE_RESTARTED"
            return 0
        fi
        sleep 1
        i=$((i + 1))
    done
    echo "BRIDGE_NOT_STARTED"
    return 1
}

do_guard_status() {
    gp=$(cat "$GUARDPID" 2>/dev/null)
    galive=0; alive "$gp" && galive=1
    goom="none"
    if [ "$galive" = "1" ]; then goom=$(cat "/proc/$gp/oom_score_adj" 2>/dev/null || echo "?"); fi
    kalive=0; keeper_alive && kalive=1
    balive=0; bridge_alive && balive=1
    bbeat=0; bridge_beat_alive && bbeat=1
    lalive=0; app_ui_alive && lalive=1
    off=0; [ -f "$GUARDOFF" ] && off=1
    unit=missing; [ -f "$GUARDUNIT" ] && unit=installed
    beat=$(cat "$GUARDBEAT" 2>/dev/null); now=$(date +%s 2>/dev/null)
    age=-1
    case "$beat" in ''|*[!0-9]*) ;; *) case "$now" in ''|*[!0-9]*) ;; *) age=$((now - beat)) ;; esac ;; esac
    # v8.9.378 (review, رعد): beat_age above is the GUARD's own beat. The screen called it the bridge's heartbeat, so it
    # showed a number that was always small even with the bridge dead for an hour. The bridge's own age is its own field.
    bbn=$(bridge_beat_newest); bage=-1
    case "$bbn" in ''|*[!0-9]*) ;; *) case "$now" in ''|*[!0-9]*) ;; *) bage=$((now - bbn)) ;; esac ;; esac
    # v8.9.376 (owner's screen, 30 Dec 2026): 37 MB free of 1782 after four minutes, load 11, and the guard was starting
    # the bridge every 20 s. The numbers that show it are on the same line now, so the screen answers "what is eating the
    # memory" without a shell: how much is left, and how many of our processes are alive.
    mem=$(awk '/^MemAvailable:/{print int($2/1024)}' /proc/meminfo 2>/dev/null)
    case "$mem" in ''|*[!0-9]*) mem=-1 ;; esac
    memt=$(awk '/^MemTotal:/{print int($2/1024)}' /proc/meminfo 2>/dev/null)
    case "$memt" in ''|*[!0-9]*) memt=-1 ;; esac
    # the three largest resident processes, as "rss:name", so the screen says who is holding the memory
    top=$(ps -eo pid,rss,args 2>/dev/null | awk 'NR > 1 && $2 + 0 > 0 { print $2, $3 }' | sort -rn | head -3 | awk '{ printf "%s:%s,", $1, $2 }' 2>/dev/null)
    top=${top%,}
    bprocs=$(ps -eo args 2>/dev/null | grep -v grep | grep -c "APLMusalla[.]Bridge")
    case "$bprocs" in ''|*[!0-9]*) bprocs=-1 ;; esac
    gprocs=$(ps -eo args 2>/dev/null | grep -v grep | grep -c "bg-daemon[.]sh")
    case "$gprocs" in ''|*[!0-9]*) gprocs=-1 ;; esac
    echo "GUARD_STATUS alive=$galive pid=${gp:-none} oom=$goom keeper=$kalive bridge=$balive launcher=$lalive disabled=$off boot_unit=$unit beat_age=$age bridge_beat_age=$bage beat_ok=$bbeat mem_mb=$mem mem_total_mb=$memt bridge_procs=$bprocs daemon_procs=$gprocs top_procs=$top"
    echo "GUARD_EVENTS_BEGIN"
    tail -n 10 "$GUARDSTATE" 2>/dev/null
    echo "GUARD_EVENTS_END"
    return 0
}

do_guard_uninstall() {
    # The disable file comes first, so the keeper's next tick and the boot unit
    # never re-arm the guard while we are killing it.
    : > "$GUARDOFF" 2>/dev/null
    gp=$(cat "$GUARDPID" 2>/dev/null)
    [ -n "$gp" ] && kill "$gp" 2>/dev/null
    rm -f "$GUARDPID" "$GUARDBEAT" "$RUNDIR"/guard.once.* 2>/dev/null
    rm -rf "$GUARDLOCK" 2>/dev/null
    # Uninstall undoes the AirPlay deactivation ONLY when our marker says we applied
    # it: an AirPlay that Samsung or the owner disabled for another reason stays as it is.
    if [ -f "$AIRPLAYWEDIS" ] && command -v pkgcmd >/dev/null 2>&1; then
        pkgcmd -A -t tpk -n com.samsung.tv.airplay-app --global >/dev/null 2>&1; rc1=$?
        pkgcmd -A -t wgt -n NRi6kdBYJ0 --global >/dev/null 2>&1; rc2=$?
        if [ "$rc1" = 0 ]; then
            rm -f "$AIRPLAYWEDIS" 2>/dev/null
            guard_event "airplay-restored why=uninstall widget_rc=$rc2"
        else
            guard_event "airplay-restore-failed why=uninstall rc=$rc1/$rc2"
        fi
    fi
    rm -f "$GUARDUNIT" "$GUARDUNITDIR/default.target.wants/apl-guard.service" "$GUARDWATCH" 2>/dev/null
    kp=$(cat "$KEEPERPID" 2>/dev/null); sp=$(cat "$SUPFILE" 2>/dev/null)
    for p in "$kp" "$sp"; do
        [ -n "$p" ] && echo 0 > "/proc/$p/oom_score_adj" 2>/dev/null
    done
    guard_event "guard-uninstalled"
    echo "GUARD_UNINSTALLED"
    return 0
}

do_guard_enable() {
    rm -f "$GUARDOFF" 2>/dev/null
    [ -f "$GUARDUNIT" ] || install_boot_unit || true
    start_guard
    guard_event "guard-enabled"
    echo "GUARD_ENABLED"
    return 0
}

do_airplay_on() {
    : > "$AIRPLAYOFF" 2>/dev/null
    airplay_deactivate_pkgs
    apids=$(airplay_pids)
    if [ -n "$apids" ]; then
        pkgcmd -k -n com.samsung.tv.airplay-app --global >/dev/null 2>&1 || true
        for p in $apids; do kill "$p" 2>/dev/null; done
    fi
    guard_event "airplay-keepoff-enabled"
    echo "AIRPLAY_KEEP_OFF_ON"
    return 0
}

# Turning the option off only stops the enforcement: AirPlay is left exactly as
# it is (still deactivated if it was). It is never re-activated from here.
do_airplay_off() {
    rm -f "$AIRPLAYOFF" 2>/dev/null
    guard_event "airplay-keepoff-disabled"
    echo "AIRPLAY_KEEP_OFF_OFF"
    return 0
}

do_airplay_restore() {
    # Explicit user action (the Vetro window's restore button): re-activate the two
    # AirPlay packages. Syntax verified on a TV (pkgcmd --help, Tizen 6.5,
    # 2026-12-03): "-A, --activate  enable package or app" with -t/-n/--global, the same
    # documented form as the -D call above. Never called on option cancel: cancelling
    # only stops the enforcement, per the owner's instruction. The success event is
    # logged only when the tpk command actually succeeds (the widget logs its own rc).
    if command -v pkgcmd >/dev/null 2>&1; then
        pkgcmd -A -t tpk -n com.samsung.tv.airplay-app --global >/dev/null 2>&1; rc1=$?
        pkgcmd -A -t wgt -n NRi6kdBYJ0 --global >/dev/null 2>&1; rc2=$?
        if [ "$rc1" = 0 ]; then
            rm -f "$AIRPLAYWEDIS" 2>/dev/null
            guard_event "airplay-restored why=user-restore widget_rc=$rc2"
        else
            guard_event "airplay-restore-failed why=user-restore rc=$rc1/$rc2"
        fi
    else
        guard_event "airplay-restore-failed why=no-pkgcmd"
    fi
    do_airplay_status
    return 0
}

do_airplay_status() {
    on=0; [ -f "$AIRPLAYOFF" ] && on=1
    apids=$(airplay_pids)
    nrun=0; [ -n "$apids" ] && nrun=$(echo $apids | wc -w)
    pkg="unknown"
    if command -v pkgcmd >/dev/null 2>&1; then
        if pkgcmd -l 2>/dev/null | grep -q "com.samsung.tv.airplay-app"; then pkg="installed"; else pkg="absent"; fi
    fi
    wed=0; [ -f "$AIRPLAYWEDIS" ] && wed=1
    echo "AIRPLAY_STATUS keepoff=$on running=$nrun package=$pkg wedisabled=$wed"
    echo "AIRPLAY_EVENTS_BEGIN"
    grep "airplay" "$GUARDSTATE" 2>/dev/null | tail -n 5
    echo "AIRPLAY_EVENTS_END"
    return 0
}

# ---------------------------------------------------------------- commands

# Keep the launcher AND the bridge on Vetro's Extra-performance keep-open list, so that mode's background cleanup never
# closes them (his ask: always on, no switch). The file is Vetro's own saved state; the merge keeps every other entry.
# v8.9.376 (the owner's own vetro-performance.json, 30 Dec 2026): the list held ["APLMusalla.Home"] only. The launcher was
# protected and the bridge - the thing every root call goes through - was not, so the performance mode closed it, the
# guard started it again 20 s later, and that loop is what produced "why=missing", the root silence and the slow answers.
# The old version returned as soon as the launcher was listed, so the bridge could never be added afterwards.
# v8.9.376 (review, رعد): the ids are matched inside the keepOpen array itself. A grep over the whole file would count an
# id that Vetro writes somewhere else (its own launcher entry, a history field) as already on the list and skip the insert.
keepopen_list() {
    sed -n 's/.*"keepOpen"[[:space:]]*:[[:space:]]*\[\([^]]*\)\].*/\1/p' "$1" 2>/dev/null | head -n 1
}
vetro_guard() {
    vf="${VETRO_PERF_FILE:-/opt/usr/home/owner/share/vetro-performance.json}"
    vtmp="$RUNDIR/vetro-performance.apltmp"
    if [ ! -f "$vf" ]; then
        printf '%s\n' '{"on":false,"keepOpen":["APLMusalla.Home","APLMusalla.Bridge"]}' > "$vf" 2>/dev/null \
            && log_msg "vetro guard: keep-open list created for the launcher and the bridge"
        return 0
    fi
    cp "$vf" "$vtmp" 2>/dev/null || return 0
    # v8.9.376 (review, رعد): the file is normalised BEFORE anything is decided about it, because every check below reads
    # the array and a list spread over lines, an empty list written as [ ], or a space after the colon would each make a
    # check miss - and a miss here is silent: the bridge is never added and the file looks protected.
    #  a. an array spread over more than one line is joined.
    sed ':a; /"keepOpen"[^]]*$/ { N; s/\n/ /; ba }' "$vtmp" > "$vtmp.j" 2>/dev/null
    [ -s "$vtmp.j" ] && mv -f "$vtmp.j" "$vtmp" 2>/dev/null
    #  b. an empty list written as [ ] would have become ["A", ] - not JSON.
    sed 's/"keepOpen"[[:space:]]*:[[:space:]]*\[[[:space:]]*\]/"keepOpen":[]/' "$vtmp" > "$vtmp.e" 2>/dev/null
    [ -s "$vtmp.e" ] && mv -f "$vtmp.e" "$vtmp" 2>/dev/null
    #  c. a space after the colon.
    sed 's/"keepOpen"[[:space:]]*:[[:space:]]*\[/"keepOpen":[/' "$vtmp" > "$vtmp.norm" 2>/dev/null
    [ -s "$vtmp.norm" ] && mv -f "$vtmp.norm" "$vtmp" 2>/dev/null
    vadd=""
    vko=$(keepopen_list "$vtmp")
    for id in APLMusalla.Home APLMusalla.Bridge; do
        # the id is matched literally (-F): with a plain grep the dot in APLMusalla.Home also matches any character, so
        # APLMusallaXHome counted as the launcher and the real one was never added.
        printf '%s' "$vko" | grep -F -q "\"$id\"" 2>/dev/null || vadd="$vadd $id"
    done
    if [ -n "$vadd" ]; then
        for id in $vadd; do
            if grep -q '"keepOpen":\[\]' "$vtmp" 2>/dev/null; then
                sed "s/\"keepOpen\":\[\]/\"keepOpen\":[\"$id\"]/" "$vtmp" > "$vtmp.next" 2>/dev/null
            elif grep -q '"keepOpen":\[' "$vtmp" 2>/dev/null; then
                sed "s/\"keepOpen\":\[/\"keepOpen\":[\"$id\",/" "$vtmp" > "$vtmp.next" 2>/dev/null
            fi
            [ -s "$vtmp.next" ] && mv -f "$vtmp.next" "$vtmp" 2>/dev/null
        done
        # a comma left in front of the bracket is not valid JSON: drop it before the file is ever written
        sed 's/,[[:space:]]*\]/]/' "$vtmp" > "$vtmp.tc" 2>/dev/null
        [ -s "$vtmp.tc" ] && mv -f "$vtmp.tc" "$vtmp" 2>/dev/null
        vko=$(keepopen_list "$vtmp")
        if [ -s "$vtmp" ] && printf '%s' "$vko" | grep -F -q '"APLMusalla.Home"' 2>/dev/null && printf '%s' "$vko" | grep -F -q '"APLMusalla.Bridge"' 2>/dev/null; then
            cat "$vtmp" > "$vf" 2>/dev/null && log_msg "vetro guard: launcher and bridge on the performance keep-open list"
        fi
    fi
    rm -f "$vtmp" "$vtmp.next" "$vtmp.j" "$vtmp.e" "$vtmp.norm" "$vtmp.tc" 2>/dev/null
    return 0
}

do_start() {
    url="$1"
    [ -n "$url" ] || url=$(cat "$URLFILE" 2>/dev/null)
    [ -n "$url" ] || { echo "NOURL"; return 1; }
    valid_url "$url" || { echo "BADURL"; return 1; }

    old=$(cat "$URLFILE" 2>/dev/null)
    pid=$(running_pid)
    echo "$url" > "$URLFILE"
    rm -f "$PAUSEFILE"
    : > "$WANTFILE"

    # a media app owns the audio right now: an explicit start is recorded, and
    # playback begins on its own when the foreground leaves the media app
    if [ -f "$YIELDFILE" ]; then
        log_msg "start recorded while yielded ($url)"
        echo "YIELDED $url"
        return 0
    fi

    if [ -d "$ALERTLOCK" ]; then
        log_msg "play requested during an alert; the alert worker starts the radio when it ends"
        echo "DEFERRED"
        return 0
    fi

    if [ -n "$pid" ] && [ "$old" = "$url" ] && group_has_player "$pid"; then
        unmute_pulse_streams
        start_supervisor
        purl=$(cat "$PLAYURLFILE" 2>/dev/null)
        [ -n "$purl" ] || purl="$url"
        echo "PLAYING $pid $purl"
        return 0
    fi

    [ -n "$pid" ] && kill_player >/dev/null 2>&1
    out=$(spawn_player "$url")
    start_supervisor
    echo "$out"
    [ "${out%% *}" = "PLAYING" ] && return 0
    return 1
}

do_stop() {
    rm -f "$WANTFILE" "$PAUSEFILE" "$YIELDFILE"
    kill_player >/dev/null 2>&1
    rm -f "$RETRYFILE"
    if ! supervise_needed; then
        sp=$(cat "$SUPFILE" 2>/dev/null)
        [ -n "$sp" ] && kill "$sp" 2>/dev/null
        rm -f "$SUPFILE"
        rmdir "$LOCKDIR" 2>/dev/null
    fi
    echo "STOPPED"
}

do_pause() {
    rm -f "$YIELDFILE"
    url=$(cat "$URLFILE" 2>/dev/null)
    if wanted; then
        : > "$PAUSEFILE"
        kill_player >/dev/null 2>&1
        echo "PAUSED $url"
        return 0
    fi
    echo "NOTHING"
    return 1
}

do_resume() {
    url=$(cat "$URLFILE" 2>/dev/null)
    if [ -z "$url" ]; then echo "NOTHING"; return 1; fi
    rm -f "$PAUSEFILE" "$YIELDFILE"
    do_start "$url"
}

do_ensure() {
    vetro_guard
    start_keeper
    start_supervisor
    repair_pulse_streams
    wanted || { echo "STOPPED"; return 1; }
    paused && { echo "PAUSED $(cat "$URLFILE" 2>/dev/null)"; return 1; }
    pid=$(running_pid)
    if [ -n "$pid" ] && group_has_player "$pid"; then
        purl=$(cat "$PLAYURLFILE" 2>/dev/null)
        [ -n "$purl" ] || purl=$(cat "$URLFILE" 2>/dev/null)
        echo "PLAYING $pid $purl"
        return 0
    fi
    do_start "$(cat "$URLFILE" 2>/dev/null)"
}

do_hdmi_recover() {
    : > "$HDMINUDGE"
    repair_pulse_streams
    check_all_schedules
    start_keeper
    start_supervisor
    # If supervisor wasn't running (no schedules/radio), nothing else to do;
    # if radio is wanted and supervisor is running, check_hdmi_transition will re-bind cleanly.
    echo "HDMI_RECOVER"
}

do_status() {
    url=$(cat "$URLFILE" 2>/dev/null)
    pid=$(running_pid)
    if [ -n "$pid" ] && group_has_player "$pid"; then
        purl=$(cat "$PLAYURLFILE" 2>/dev/null)
        [ -n "$purl" ] || purl="$url"
        echo "PLAYING $pid $purl"
        return 0
    fi
    if paused; then echo "PAUSED $url"; return 0; fi
    if wanted && [ -f "$YIELDFILE" ]; then echo "YIELDED $url"; return 0; fi
    if wanted; then echo "STARTING $url"; return 0; fi
    echo "STOPPED"
    return 0
}

do_tick() {
    vetro_guard
    repair_pulse_if_due
    check_all_schedules
    start_keeper
    start_supervisor
    start_remap_watcher
    if [ ! -f "$GUARDOFF" ]; then
        [ -f "$GUARDUNIT" ] || install_boot_unit || true
        start_guard
    fi
    do_status
}

do_health() {
    kp=$(cat "$KEEPERPID" 2>/dev/null); sp=$(cat "$SUPFILE" 2>/dev/null); ap=$(cat "$ALERTPID" 2>/dev/null)
    kstate=0; sstate=0; astate=0; hstate=0
    alive "$kp" && kstate=1
    alive "$sp" && sstate=1
    alive "$ap" && astate=1
    is_hdmi_fg && hstate=1
    pdir=$(find_pulse_dir 2>/dev/null || echo "")
    echo "HEALTH keeper=$kstate supervisor=$sstate alert=$astate hdmi=$hstate pulse=${pdir:-none}"
}

do_decoder_snapshot() {
    echo "APL_DECODER_CAPABILITY_SNAPSHOT"
    if ! command -v gst-inspect-1.0 >/dev/null 2>&1; then
        echo "GST_INSPECT=missing"
        return 0
    fi
    echo "GST_INSPECT=present"
    for element in avdec_mp3 mpg123audiodec mad omxaudiodec omxaudiodeco mpegaudioparse decodebin uridecodebin pulsesink alsasink; do
        if gst-inspect-1.0 "$element" >/dev/null 2>&1; then
            echo "$element=yes"
        else
            echo "$element=no"
        fi
    done
}

do_pulse_snapshot() {
    echo "APL_PULSE_CONNECTION_SNAPSHOT"
    echo "ID=$(id 2>/dev/null || echo unknown)"
    echo "DEFAULT_PACTL=$(pactl info >/dev/null 2>&1; echo $?)"
    tools=""
    for tool in pactl paplay pacat mpg123 ffplay ffmpeg aplay gst-launch-1.0; do
        command -v "$tool" >/dev/null 2>&1 && tools="$tools $tool"
    done
    echo "AUDIO_TOOLS=${tools# }"
    seen=""
    for pdir in /run/pulse /var/run/pulse /run/user/*/pulse /var/run/user/*/pulse; do
        [ -S "$pdir/native" ] || continue
        case " $seen " in *" $pdir "*) continue ;; esac
        seen="$seen $pdir"
        perms=$(ls -ld "$pdir" "$pdir/native" 2>/dev/null | tr '\n' '|')
        info=$(PULSE_RUNTIME_PATH="$pdir" PULSE_SERVER="unix:$pdir/native" pactl info 2>&1)
        rc=$?
        server=$(printf '%s\n' "$info" | awk -F': ' '/^Server String:/{print $2; exit}')
        sink=$(printf '%s\n' "$info" | awk -F': ' '/^Default Sink:/{print $2; exit}')
        err=$(printf '%s' "$info" | tr '\r\n' '  ' | tail -c 180)
        echo "SOCKET=$pdir/native"
        echo "PERMS=$perms"
        echo "PACTL_RC=$rc"
        echo "SERVER=${server:-none}"
        echo "DEFAULT_SINK=${sink:-none}"
        [ "$rc" = "0" ] || echo "PACTL_ERROR=${err:-none}"
    done
    [ -n "$seen" ] || echo "SOCKET=none"
}

do_diagnostic() {
    echo "APL_AUDIO_DIAGNOSTIC daemon=$DAEMON_VER"
    echo "DATADIR=$DATADIR mode=$(stat -c '%a' "$DATADIR" 2>/dev/null || echo unknown) uid=$(stat -c '%u' "$DATADIR" 2>/dev/null || echo unknown)"
    echo "DAEMON_SOURCE=$APL_DAEMON_SOURCE mode=$(stat -c '%a' "$APL_DAEMON_SOURCE" 2>/dev/null || echo unknown) uid=$(stat -c '%u' "$APL_DAEMON_SOURCE" 2>/dev/null || echo unknown) euid=$(id -u 2>/dev/null || echo unknown) verify=$(verify_daemon_source && echo pass || echo reject)"
    echo "TIME=$(date '+%Y-%m-%d %H:%M:%S' 2>/dev/null || echo unknown)"
    echo "FOREGROUND=$(foreground_app 2>/dev/null || echo unavailable)"
    echo "RADIO wanted=$(wanted && echo yes || echo no) paused=$(paused && echo yes || echo no) pid=$(running_pid 2>/dev/null || echo none) pipe=$(cat "$PIPEFILE" 2>/dev/null || echo none)"
    pdir=$(find_pulse_dir 2>/dev/null || echo "")
    echo "PULSE=${pdir:-none} pactl=$(command -v pactl >/dev/null 2>&1 && echo yes || echo no)"
    echo "PLAYER_BIN=$(player_bin 2>/dev/null || echo none)"
    echo "PLAYER_PID=$(running_pid 2>/dev/null || echo none)"
    echo "KEEPER_PID=$(cat "$KEEPERPID" 2>/dev/null || echo none)"
    echo "SUPERVISOR_PID=$(cat "$SUPFILE" 2>/dev/null || echo none)"
    pulse_stream_summary
    echo "RECENT_EVENTS"
    tail -n 48 "$LOGFILE" 2>/dev/null || true
}

do_sounds_check() {
    for k in fajr dhuhr asr maghrib isha task; do
        f=$(find_sound_file "$k")
        if [ -z "$f" ] || [ ! -f "$f" ]; then
            echo "MISSING $k"
            return 1
        fi
    done
    rroot=$(find_real_wgt_root)
    for k in fajr dhuhr asr maghrib isha; do
        if [ ! -f "$DATADIR/sounds/prayer/$k.wav" ] && { [ -z "$rroot" ] || [ ! -f "$rroot/sounds/prayer/$k.wav" ]; }; then
            echo "MISSING $k.wav"
            return 1
        fi
    done
    echo "OK $(find_wgt_root)"
    return 0
}

# v4.6: the root daemon copies the sounds from the installed package itself
# (one fast cp per file) instead of the launcher uploading them in many chunks.
do_sounds_sync() {
    rroot=$(find_real_wgt_root)
    if [ -z "$rroot" ]; then echo "NOROOT"; return 1; fi
    mkdir -p "$DATADIR/sounds/prayer" 2>/dev/null
    for k in fajr dhuhr asr maghrib isha; do
        for ext in wav mp3; do
            src="$rroot/sounds/prayer/$k.$ext"
            dst="$DATADIR/sounds/prayer/$k.$ext"
            [ -f "$src" ] || continue
            cmp -s "$src" "$dst" 2>/dev/null || cp -f "$src" "$dst" 2>/dev/null
        done
    done
    if [ -f "$rroot/sounds/task-alert.wav" ]; then
        cmp -s "$rroot/sounds/task-alert.wav" "$DATADIR/sounds/task-alert.wav" 2>/dev/null || cp -f "$rroot/sounds/task-alert.wav" "$DATADIR/sounds/task-alert.wav" 2>/dev/null
    fi
    if [ -f "$rroot/sounds/ramadan-cannon.wav" ]; then
        cmp -s "$rroot/sounds/ramadan-cannon.wav" "$DATADIR/sounds/ramadan-cannon.wav" 2>/dev/null || cp -f "$rroot/sounds/ramadan-cannon.wav" "$DATADIR/sounds/ramadan-cannon.wav" 2>/dev/null
    fi
    echo "SYNCED $rroot"
    return 0
}

do_last_fired() {
    lp=$(cat "$LASTPRAYER" 2>/dev/null | tr -d '\r\n')
    lt=$(cat "$LASTTASK" 2>/dev/null | tr -d '\r\n')
    printf 'PRAYER=%s\tTASK=%s\n' "$lp" "$lt"
}

case "$1" in
    start)         do_start "$2" ;;
    stop)          do_stop ;;
    pause)         do_pause ;;
    resume)        do_resume ;;
    ensure)        do_ensure ;;
    hdmi-recover)  do_hdmi_recover ;;
    status)        do_status ;;
    tick|heartbeat) do_tick ;;
    alert)           trigger_alert_bg "$2" "$3" "$4"; start_keeper ;;
    alert-in)        trigger_alert_later "$2" "$3" "$4" "$5"; start_keeper ;;
    repair)           repair_pulse_streams; echo REPAIRED ;;
    health)           do_health ;;
    diagnostic)       do_diagnostic ;;
    pulse-snapshot)   do_pulse_snapshot ;;
    decoder-snapshot) do_decoder_snapshot ;;
    sounds-ok)        do_sounds_check ;;
    sounds-sync)      do_sounds_sync ;;
    last-fired)    do_last_fired ;;
    version)       echo "$DAEMON_VER" ;;
    log)           tail -n 25 "$LOGFILE" 2>/dev/null ;;
    remap-ensure)  start_remap_watcher; echo "REMAP_OK" ;;
    remap-stop)    rm -f "$REMAPPID"; echo "REMAP_STOPPED" ;;
    guard-status)    do_guard_status ;;
    bridge-restart)  do_bridge_restart ;;
    airplay-keepoff-on)   do_airplay_on ;;
    airplay-keepoff-off)  do_airplay_off ;;
    airplay-status)       do_airplay_status ;;
    airplay-restore)      do_airplay_restore ;;
    guard-enable)    do_guard_enable ;;
    guard-uninstall) do_guard_uninstall ;;
    guard-arm)       start_guard; echo "GUARD_ARMED" ;;
    guard-check)     if guard_check; then echo "GUARD_CHECK_OK"; else echo "GUARD_DISABLED"; fi ;;
    _guard)          guard_loop ;;
    _supervise)     supervise_loop ;;
    _keeper)         keeper_loop ;;
    _remap_watcher)  remap_loop ;;
    _alert_worker)   run_alert_worker "$2" "$3" "$4" ;;
    _alert_later)    run_alert_later "$2" "$3" "$4" "$5" ;;
    *)
        echo "USAGE start|stop|pause|resume|ensure|hdmi-recover|status|tick|heartbeat|alert|repair|health|diagnostic|sounds-ok|sounds-sync|last-fired|version|log|guard-status|bridge-restart|guard-enable|guard-uninstall|guard-arm|guard-check|airplay-keepoff-on|airplay-keepoff-off|airplay-status|airplay-restore"
        ;;
esac
exit 0
