#!/bin/sh
# v4.18: radio pipelines name a real software decoder (omx dies on this stream) and every
# Pulse route is pinned to S16LE stereo (the TV's server would otherwise negotiate u8 mono).
cd "$(dirname "$0")/.." || exit 1
SRC=app/background/daemon.sh
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
PASS=0; FAIL=0
ok() { if [ "$2" = "$3" ]; then PASS=$((PASS+1)); echo "  ok  $1"; else FAIL=$((FAIL+1)); echo "FAIL  $1 (want [$3] got [$2])"; fi; }

exfn() { awk -v n="$1" '$0 ~ "^"n"\\(\\) \\{" {f=1} f {print} f && /^}/ {exit}' "$SRC"; }
{ exfn pick_decoder; exfn pipe_cmd; } > "$T/fns.sh"
grep -q '^PULSECAPS=' "$SRC" && PULSECAPS=$(sed -n "s/^PULSECAPS='\(.*\)'.*/\1/p" "$SRC")
RUNDIR="$T/run"; mkdir -p "$RUNDIR"
find_pulse_dir() { echo ""; }
mkdir -p "$T/bin"
cat > "$T/bin/gst-inspect-1.0" <<'G'
#!/bin/sh
case "$1" in mpg123audiodec|faad) exit 0 ;; *) exit 1 ;; esac
G
chmod +x "$T/bin/gst-inspect-1.0"
PATH="$T/bin:$PATH"
. "$T/fns.sh"

# decoder picking: first shipped decoder wins, cached on disk
d=$(pick_decoder mp3); ok "mp3 decoder picked" "$d" "mpg123audiodec"
ok "mp3 pick cached" "$(cat "$RUNDIR/dec.mp3")" "mpg123audiodec"
d=$(pick_decoder aac); ok "aac decoder picked" "$d" "faad"
# with no decoder present the pick is 'none' and routes 0/1 disable themselves
cat > "$T/bin/gst-inspect-1.0" <<'G'
#!/bin/sh
exit 1
G
rm -f "$RUNDIR/dec.mp3" "$RUNDIR/dec.aac"
if pick_decoder mp3 >/dev/null 2>&1; then r=0; else r=1; fi; ok "no decoder: pick fails" "$r" "1"
ok "no decoder: nothing cached (re-probed later)" "$([ -f "$RUNDIR/dec.mp3" ] && echo cached || echo none)" "none"
p=$(pipe_cmd gst-launch-1.0 "https://x/y" 0); ok "no decoder: route 0 empty" "[-$p-]" "[--]"

# with decoders: routes 0/1 are explicit, every pulse route carries converters + caps
cat > "$T/bin/gst-inspect-1.0" <<'G'
#!/bin/sh
case "$1" in avdec_mp3|avdec_aac) exit 0 ;; *) exit 1 ;; esac
G
rm -f "$RUNDIR/dec.mp3" "$RUNDIR/dec.aac"
p=$(pipe_cmd gst-launch-1.0 "https://x/y" 0)
case "$p" in *souphttpsrc*mpegaudioparse*avdec_mp3*audioconvert*"audioresample quality=8"*"S16LE"*"channels=2"*pulsesink*) r=y ;; *) r=n ;; esac
ok "route 0: explicit mp3 chain, pinned caps" "$r" "y"
p=$(pipe_cmd gst-launch-1.0 "https://x/y" 1)
case "$p" in *souphttpsrc*aacparse*avdec_aac*pulsesink*) r=y ;; *) r=n ;; esac
ok "route 1: explicit aac chain" "$r" "y"
p=$(pipe_cmd gst-launch-1.0 "https://x/y" 2)
case "$p" in *playbin*audioconvert*"audioresample quality=8"*S16LE*pulsesink*) r=y ;; *) r=n ;; esac
ok "route 2: playbin pinned to pulsesink S16LE stereo" "$r" "y"
p=$(pipe_cmd gst-launch-1.0 "https://x/y" 3)
case "$p" in *playbin*audioconvert*audioresample*S16LE*pulsesink*) r=y ;; *) r=n ;; esac
ok "route 3: playbin pinned caps to pulsesink" "$r" "y"
case "$p" in *"quality=8"*) r=n ;; *) r=y ;; esac
ok "route 3 differs from route 2 (default resampler)" "$r" "y"
p=$(pipe_cmd gst-launch-1.0 "https://x/y" 4)
case "$p" in *playbin*audioconvert*audioresample*pulsesink*) r=y ;; *) r=n ;; esac
ok "route 4: converters to pulsesink, unpinned last resort" "$r" "y"
p=$(pipe_cmd gst-launch-1.0 "https://x/y" 5)
case "$p" in *playbin*autoaudiosink*) r=y ;; *) r=n ;; esac
ok "route 5: non-pulse last resort for outputs Pulse cannot reach (HDMI)" "$r" "y"
n=$(grep -c '^PIPELINE_TOTAL=6' "$SRC")
ok "the sweep covers 6 routes" "$n" "1"
for n in 2 3 4; do
  p=$(pipe_cmd gst-launch-1.0 "https://x/y" "$n")
  case "$p" in *autoaudiosink*|*alsasink*) r=n ;; *) r=y ;; esac
  ok "route $n: pulse only, no ALSA hijack" "$r" "y"
done

# every alert/chime Pulse path in the daemon is pinned too (no u8 anywhere)
n=$(grep -c 'PULSECAPS' "$SRC")
[ "$n" -ge 8 ] && r=y || r=n
ok "PULSECAPS used across radio+alert+chime routes ($n refs)" "$r" "y"

echo "$([ $FAIL -eq 0 ] && echo PASS || echo FAIL) ($PASS checks)"
[ $FAIL -eq 0 ]

# v4.18 fix: actually run the route command through sh -c with a stub gst-launch that prints argv
cat > "$T/bin/gst-inspect-1.0" <<'G'
#!/bin/sh
case "$1" in avdec_mp3|avdec_aac) exit 0 ;; *) exit 1 ;; esac
G
cat > "$T/bin/gst-launch-1.0" <<'G'
#!/bin/sh
for a in "$@"; do printf 'ARG[%s]\n' "$a"; done
G
chmod +x "$T/bin/gst-launch-1.0"
rm -f "$RUNDIR/dec.mp3" "$RUNDIR/dec.aac"
for n in 0 1 2 3 4 5; do
  p=$(pipe_cmd gst-launch-1.0 "https://x/y" "$n")
  case "$p" in *stream-properties*) sp=1 ;; *) sp=0 ;; esac
  ok "route $n: no stream-properties (tags travel in PULSE_PROP env)" "$sp" "0"
  out=$(sh -c "export PULSE_PROP='media.role=event application.name=APL_Launcher application.id=APLMusalla.Home'; $p" 2>&1)
  bare=$(printf '%s\n' "$out" | grep -vc '^ARG\[')
  ok "route $n runs on sh: no stray words" "$bare" "0"
done
grep -c "export PULSE_PROP=" "$SRC" | grep -q . || exit 1

# a fallback mirror never overwrites the chosen station in URLFILE; the playing
# address is tracked in PLAYURLFILE so status can show it (and the page can say so)
ok "fallback keeps the requested url in URLFILE" "$(exfn spawn_player_inner | grep -cF '> "$URLFILE"')" "0"
ok "the playing address is recorded on success" "$(exfn try_url_pipelines | grep -cF '> "$PLAYURLFILE"')" "1"
ok "status reports the actual playing address" "$(exfn do_status | grep -cF 'PLAYURLFILE')" "1"
ok "killing the player forgets the playing address" "$(exfn kill_player | grep -cF 'PLAYURLFILE')" "1"

# v4.22: fast sweep + route learning
ok "no blind sleep before the aliveness poll" "$(exfn try_url_pipelines | grep -c ' sleep 2$')" "0"
ok "early death polled with usleep" "$(exfn try_url_pipelines | grep -c 'usleep 200000')" "1"
ok "a failed route is remembered with a timestamp" "$(exfn route_mark_bad | grep -cF 'date +%s')" "1"
ok "known-bad routes are skipped while fresh" "$(exfn route_known_bad | grep -cF 'BAD_ROUTE_TTL')" "1"
ok "a full sweep failure clears the marks (no lockout)" "$(exfn try_url_pipelines | grep -c 'route_clear_bad')" "1"
ok "a proven route is remembered per address" "$(exfn try_url_pipelines | grep -c 'route_cache_put')" "1"
ok "spawning starts from the remembered route" "$(exfn spawn_player_inner | grep -c 'route_cache_get')" "2"
ok "the sink-input wait never applies off Pulse" "$(exfn try_url_pipelines | grep -cF '0|1|2|3|4) radio_pulse_stream_present')" "1"
ok "learning resets with the supervisor" "$(exfn supervise_loop | grep -cF 'rm -f "$BADROUTES"')" "1"
ok "the last resort is outside the rotation" "$(exfn try_url_pipelines | grep -cF 'order="$order 5"')" "1"
ok "no blind sleep before the aliveness poll" "$(exfn try_url_pipelines | grep -c ' sleep 2$')" "0"
ok "kill_player still drops PIPEFILE (cache replaces it)" "$(exfn kill_player | grep -cF '"$PIPEFILE"')" "1"

echo "pass=$PASS fail=$FAIL"
[ "$FAIL" = 0 ]
