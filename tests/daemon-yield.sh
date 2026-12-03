#!/bin/sh
# v4.18: the radio yields ONLY to known external media apps, and the yield is sticky
# (marker the supervisor respects) until the foreground leaves the media app.
# Real functions are awk-extracted from daemon.sh; TV externals are stubbed.
cd "$(dirname "$0")/.." || exit 1
SRC=app/background/daemon.sh
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
PASS=0; FAIL=0
ok() { if [ "$2" = "$3" ]; then PASS=$((PASS+1)); echo "  ok  $1"; else FAIL=$((FAIL+1)); echo "FAIL  $1 (want [$3] got [$2])"; fi; }

exfn() { awk -v n="$1" '$0 ~ "^"n"\\(\\) \\{" {f=1} f {print} f && /^}/ {exit}' "$SRC"; }

{
  exfn wanted; exfn paused; exfn is_apl_foreground; exfn is_media_app
  exfn check_foreground_transition; exfn do_status
} > "$T/fns.sh"

DATADIR="$T/data"; RUNDIR="$T/run"; mkdir -p "$DATADIR" "$RUNDIR"
URLFILE="$DATADIR/radio.url"; WANTFILE="$DATADIR/radio.want"; PAUSEFILE="$DATADIR/radio.paused"
FOREGROUNDFILE="$DATADIR/foreground-app"; YIELDFILE="$RUNDIR/audio.yielded"

# stubs (functions beat any PATH export)
KILLED=0
kill_player() { KILLED=$((KILLED+1)); }
repair_pulse_streams() { :; }
check_all_schedules() { :; }
log_msg() { :; }
running_pid() { :; }
group_has_player() { return 1; }
FG=""
foreground_app() { [ -n "$FG" ] || return 1; printf '%s' "$FG"; }
app_launcher() { :; }

. "$T/fns.sh"

# -- is_media_app patterns --
is_media_app "org.tizen.netflix-app";        ok "netflix is a media app" "$?" "0"
is_media_app "9Ur5IzDKqV.TizenYouTube";      ok "youtube is a media app" "$?" "0"
is_media_app "com.samsung.tv.aria-video";    ok "prime (aria-video) is a media app" "$?" "0"
is_media_app "kIciSQlYEM.plex";              ok "plex is a media app" "$?" "0"
is_media_app "org.tizen.tv-viewer";          ok "tv-viewer is NOT a media app" "$?" "1"
is_media_app "vetrotvapp.ui";                ok "Vetro home is NOT a media app" "$?" "1"
is_media_app "org.tizen.home";               ok "system home is NOT a media app" "$?" "1"
is_media_app "org.tizen.settings";           ok "settings is NOT a media app" "$?" "1"
printf 'myiptvplayer\n' > "$DATADIR/yield-apps.list"
is_media_app "AbCdEf.myIPTVPlayer";          ok "on-device yield-apps.list entry matches" "$?" "0"
rm -f "$DATADIR/yield-apps.list"

# -- transitions: baseline first, then a change acts --
: > "$WANTFILE"; echo "https://x/y" > "$URLFILE"
FG="APLMusalla.Home"; check_foreground_transition            # baseline
FG="org.tizen.netflix-app"; check_foreground_transition
ok "media app: kill_player called" "$KILLED" "1"
ok "media app: yield marker set" "$([ -f "$YIELDFILE" ] && echo y || echo n)" "y"
do_status | grep -q '^YIELDED '; ok "status reports YIELDED" "$?" "0"

# a second tick on the same app must not kill again (no foreground change)
check_foreground_transition
ok "same app again: no second kill" "$KILLED" "1"

# leaving to the Vetro home clears the yield, without a kill
FG="vetrotvapp.ui"; check_foreground_transition
ok "home after media: marker cleared" "$([ -f "$YIELDFILE" ] && echo y || echo n)" "n"
ok "home after media: no extra kill" "$KILLED" "1"

# returning straight to the launcher clears the yield too (was: early return kept the marker)
FG="org.tizen.netflix-app"; check_foreground_transition
ok "media app again: marker set" "$([ -f "$YIELDFILE" ] && echo y || echo n)" "y"
FG="APLMusalla.Home"; check_foreground_transition
ok "launcher after media: marker cleared" "$([ -f "$YIELDFILE" ] && echo y || echo n)" "n"
KILLED=1

# Vetro home from the launcher never yields
FG="APLMusalla.Home"; check_foreground_transition
FG="vetrotvapp.ui"; check_foreground_transition
ok "leaving to home: no kill" "$KILLED" "1"
ok "leaving to home: no marker" "$([ -f "$YIELDFILE" ] && echo y || echo n)" "n"

# HDMI / tv-viewer never yields
FG="org.tizen.tv-viewer"; check_foreground_transition
ok "HDMI: no kill" "$KILLED" "1"
ok "HDMI: no marker" "$([ -f "$YIELDFILE" ] && echo y || echo n)" "n"

# nothing wanted: a media app sets no marker and kills nothing
rm -f "$WANTFILE"
FG="APLMusalla.Home"; check_foreground_transition
FG="org.tizen.netflix-app"; check_foreground_transition
ok "not wanted: no kill on media app" "$KILLED" "1"
ok "not wanted: no marker" "$([ -f "$YIELDFILE" ] && echo y || echo n)" "n"

# do_status: wanted without a marker still reads STARTING
: > "$WANTFILE"
do_status | grep -q '^STARTING '; ok "wanted without marker reads STARTING" "$?" "0"

# -- do_start defers while an alert holds the lock --
exfn do_start > "$T/fns2.sh"
ALERTLOCK="$RUNDIR/alert.lock"
valid_url() { return 0; }
spawn_player() { echo "PLAYING 9 $1"; }
start_supervisor() { :; }
unmute_pulse_streams() { :; }
. "$T/fns2.sh"
mkdir "$ALERTLOCK"
out=$(do_start "https://x/y")
ok "alert active: start is deferred" "$out" "DEFERRED"
ok "alert active: want is still recorded" "$([ -f "$WANTFILE" ] && echo y || echo n)" "y"
rmdir "$ALERTLOCK"
out=$(do_start "https://x/y")
ok "after the alert: start spawns" "${out%% *}" "PLAYING"

# -- do_start respects the yield marker --
: > "$YIELDFILE"
out=$(do_start "https://x/y")
ok "yielded: start is recorded, not played" "$out" "YIELDED https://x/y"
ok "yielded: marker survives a start" "$([ -f "$YIELDFILE" ] && echo y || echo n)" "y"
rm -f "$YIELDFILE"

echo "$([ $FAIL -eq 0 ] && echo PASS || echo FAIL) ($PASS checks)"
[ $FAIL -eq 0 ]
