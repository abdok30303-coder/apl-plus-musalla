#!/bin/sh
# v4.22: the radio sweep fails fast and learns. A dead route must fail in well under the old
# 5s (no blind sleep 2), a healthy route is declared on the first sink-input sighting, failed
# routes are skipped for the rest of the boot, and a proven route is remembered per address.
# Extracts the real functions from app/background/daemon.sh; TV primitives are stubs.
cd "$(dirname "$0")/.." || exit 1
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
D=app/background/daemon.sh
PASS=0; FAIL=0
ok() { if [ "$2" = "$3" ]; then PASS=$((PASS+1)); echo "  ok  $1"; else FAIL=$((FAIL+1)); echo "FAIL  $1 (want [$3] got [$2])"; fi; }

for fn in pick_decoder pipe_cmd route_cache_get route_cache_put route_fail_reason proc_gone route_known_bad route_mark_bad route_clear_bad try_url_pipelines; do
    awk -v f="$fn" 'index($0, f"()")==1, /^}/' $D >> $T/fns.sh
done
for fn in pick_decoder pipe_cmd route_cache_get route_cache_put proc_gone route_known_bad try_url_pipelines; do
    grep -q "^$fn()" $T/fns.sh || { echo "FAIL: $fn not extracted"; exit 1; }
done

DATADIR=$T/data; RUNDIR=$T/run; mkdir -p "$DATADIR" "$RUNDIR"
PIDFILE="$RUNDIR/audio.pid"; PIPEFILE="$DATADIR/radio.pipe"; PLAYURLFILE="$RUNDIR/radio.playurl"
URLFILE="$DATADIR/radio.url"; BADROUTES="$RUNDIR/radio.badroutes"; ROUTECACHEFILE="$DATADIR/radio.routecache"
LOGFILE="$RUNDIR/audio.log"; RETRYFILE="$RUNDIR/audio.retry"; RETRYAT="$RUNDIR/audio.retry.at"
BYTESFILE="$RUNDIR/audio.bytes"; STALLFILE="$RUNDIR/audio.stall"; BACKOFFLOG="$RUNDIR/audio.backoff.logged"
PIPELINE_TOTAL=6; PULSECAPS='audio/x-raw,format=S16LE,channels=2'; BAD_ROUTE_TTL=120
export DATADIR RUNDIR PIDFILE PIPEFILE PLAYURLFILE URLFILE BADROUTES ROUTECACHEFILE LOGFILE \
       RETRYFILE RETRYAT BYTESFILE STALLFILE BACKOFFLOG PIPELINE_TOTAL PULSECAPS BAD_ROUTE_TTL

# instant "time": the poll loop's sleeps become no-ops (dash runs functions over PATH)
sleep() { :; }
usleep() { return 1; }
busybox() { return 1; }
find_pulse_dir() { echo ""; }
wanted() { return 0; }
alive() { kill -0 "$1" 2>/dev/null; }
group_has_player() { return 0; }
kill_group() { kill "$1" 2>/dev/null; kill -9 "$1" 2>/dev/null; return 0; }
unmute_pulse_streams() { :; }
snapshot_radio_route() { :; }
log_msg() { :; }
# PULSE_PRESENT=1: our named sink input is visible; 0: it never appears
radio_pulse_stream_present() { [ "$PULSE_PRESENT" = "1" ]; }

mkdir -p "$T/bin"
cat > "$T/bin/gst-inspect-1.0" <<'G'
#!/bin/sh
exit 1
G
# the player stub: MODE=dead exits at once (a failing route); MODE=live stays up
cat > "$T/bin/gst-launch-1.0" <<'G'
#!/bin/sh
echo "gst $GST_MODE $*" >> "$CALLS"
case "$GST_MODE" in live) exec /bin/sleep 30 ;; *) exit 1 ;; esac
G
chmod +x "$T/bin/gst-inspect-1.0" "$T/bin/gst-launch-1.0"
CALLS=$T/calls; : > "$CALLS"; export CALLS PATH="$T/bin:$PATH"

. "$T/fns.sh"
U="https://radio.example/quran"
echo "$U" > "$URLFILE"

# 1) a dead route fails fast: 6 routes sweep in under 2s of wall time and all are learned
GST_MODE=dead; PULSE_PRESENT=0; export GST_MODE
t0=$(date +%s)
try_url_pipelines gst-launch-1.0 "$U" 0 "$U" >/dev/null 2>&1 && r=0 || r=1
t1=$(date +%s)
ok "all routes dead: sweep fails" "$r" "1"
ok "all routes dead: under 2s (no blind sleeps)" "$((t1 - t0 < 2))" "1"
ok "dead sweep: no playing address recorded" "$([ -f "$PLAYURLFILE" ] && echo y || echo n)" "n"
ok "a full failure clears the marks (no lockout till reboot)" "$([ -s "$BADROUTES" ] && echo marked || echo clear)" "clear"

# 2) the next sweep after a full failure retries everything (a recovered network is picked up)
c0=$(grep -c '^gst' "$CALLS")
try_url_pipelines gst-launch-1.0 "$U" 0 "$U" >/dev/null 2>&1 && r=0 || r=1
c1=$(grep -c '^gst' "$CALLS")
ok "second sweep: still fails" "$r" "1"
ok "second sweep: every route retried" "$((c1 - c0))" "4"

# 2b) a FRESH mark skips its route (within the two-minute TTL)
: > "$CALLS"
now=$(date +%s)
for n in 2 3 4 5; do echo "$U $n $now" >> "$BADROUTES"; done
try_url_pipelines gst-launch-1.0 "$U" 0 "$U" >/dev/null 2>&1 && r=0 || r=1
ok "fresh marks: every spawnable route skipped" "$(grep -c '^gst' "$CALLS")" "0"

# 2c) an EXPIRED mark does not skip (older than the TTL)
route_clear_bad "$U"
old=$(( $(date +%s) - 300 ))
for n in 2 3 4 5; do echo "$U $n $old" >> "$BADROUTES"; done
try_url_pipelines gst-launch-1.0 "$U" 0 "$U" >/dev/null 2>&1 && r=0 || r=1
ok "expired marks: every route retried" "$(grep -c '^gst' "$CALLS")" "4"
route_clear_bad "$U"

# 3) a healthy route: first sink-input sighting wins, route remembered per address
route_clear_bad "$U"; : > "$CALLS"
GST_MODE=live; PULSE_PRESENT=1
t0=$(date +%s)
out=$(try_url_pipelines gst-launch-1.0 "$U" 2 "$U" 2>/dev/null) && r=0 || r=1
t1=$(date +%s)
ok "healthy route: sweep succeeds" "$r" "0"
ok "healthy route: PLAYING reported" "$(echo "$out" | grep -c '^PLAYING ')" "1"
ok "healthy route: starts on the requested route" "$(cat "$PIPEFILE")" "2"
ok "healthy route: route remembered per address" "$(route_cache_get "$U")" "2"
ok "healthy route: playing address recorded" "$(cat "$PLAYURLFILE")" "$U"
ok "healthy route: fast (poll, not blind sleep)" "$((t1 - t0 < 2))" "1"
kill %1 2>/dev/null; kill $(cat "$PIDFILE" 2>/dev/null) 2>/dev/null

# 4) alive but no sink input (the HDMI case): every pulse route fails and is learned,
# then the non-pulse last resort plays and is remembered
route_clear_bad "$U"; : > "$CALLS"
PULSE_PRESENT=0
out=$(try_url_pipelines gst-launch-1.0 "$U" 0 "$U" 2>/dev/null) && r=0 || r=1
ok "no sink input: the last resort saves the sweep" "$r" "0"
ok "no sink input: pulse routes learned" "$(grep -c '^'"$U"' ' "$BADROUTES")" "3"
ok "no sink input: route 5 is the one playing" "$(route_cache_get "$U")" "5"
kill $(cat "$PIDFILE" 2>/dev/null) 2>/dev/null

# 5) order: the non-Pulse last resort is NEVER tried before the pulse routes, whatever
# start_at the cache/PIPEFILE produced (start_at=4 wraps; start_at=5 starts the pulse sweep at 0)
GST_MODE=dead; PULSE_PRESENT=0
route_clear_bad "$U"; : > "$CALLS"
try_url_pipelines gst-launch-1.0 "$U" 4 "$U" >/dev/null 2>&1
ok "wrapped sweep: 4 spawnable routes tried" "$(grep -c '^gst' "$CALLS")" "4"
ok "wrapped sweep: the last resort is tried last" "$(grep '^gst' "$CALLS" | tail -1 | grep -c autoaudiosink)" "1"
ok "wrapped sweep: the first route is a pulse route" "$(grep '^gst' "$CALLS" | head -1 | grep -c pulsesink)" "1"
route_clear_bad "$U"; : > "$CALLS"
try_url_pipelines gst-launch-1.0 "$U" 5 "$U" >/dev/null 2>&1
ok "cached-5 start: pulse sweep starts at 0" "$(grep '^gst' "$CALLS" | head -1 | grep -c pulsesink)" "1"
ok "cached-5 start: the last resort is tried last" "$(grep '^gst' "$CALLS" | tail -1 | grep -c autoaudiosink)" "1"
route_clear_bad "$U"

echo "pass=$PASS fail=$FAIL"
[ "$FAIL" = 0 ]
