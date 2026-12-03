#!/bin/sh
# sh tests/daemon-quran.sh - the quran recitation mode of the background daemon:
# playlist parsing, ayah tracking from timings, jump/next/prev commands, and the
# walk of an ayah-mode playlist. Extracts the real functions from daemon.sh and
# plays through a stub gst-launch that records its args and sleeps briefly.
cd "$(dirname "$0")/.." || exit 1
D=app/background/daemon.sh
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
PASS=0; FAIL=0
ok() { if [ "$2" = "$3" ]; then PASS=$((PASS+1)); echo "  ok  $1"; else FAIL=$((FAIL+1)); echo "FAIL  $1 (want [$3] got [$2])"; fi; }

exfn() { awk -v n="$1" '$0 ~ "^"n"\\(\\) \\{" {f=1} f {print} f && /^}/ {exit}' "$D"; }
for fn in qwanted quran_running_pid kill_quran quran_mode quran_bitrate quran_url \
          quran_ayah_url quran_from_ms quran_ayah_total quran_ayah_at quran_pos_ms \
          quran_current_ayah quran_mark_pos quran_seek_cmd quran_spawn quran_loop \
          do_quran_play do_quran_stop do_quran_pause do_quran_jump do_quran_step \
          do_quran_status pipe_cmd pick_decoder player_bin valid_url kill_group \
          group_has_player alive log_msg daemon_spawn protect_oom; do
    exfn "$fn" > "$T/fn.$fn.sh"
done
for fn in quran_loop quran_spawn pipe_cmd do_quran_play do_quran_jump quran_ayah_at; do
    grep -q "^$fn()" "$T/fn.$fn.sh" || { echo "FAIL: $fn not extracted"; exit 1; }
done

DATADIR="$T/data"; RUNDIR="$T/run"; mkdir -p "$DATADIR" "$RUNDIR"
QWANT="$DATADIR/quran.want"; QLIST="$DATADIR/quran.playlist"; QIDX="$DATADIR/quran.idx"
QREQ="$RUNDIR/quran.req"; QPIDF="$RUNDIR/quran.pid"; QSTART="$RUNDIR/quran.start"
QPIPE="$DATADIR/quran.pipe"; QPAUSE="$DATADIR/quran.paused"; QEND="$RUNDIR/quran.ended"
QLOCK="$RUNDIR/quran.lock"
YIELDFILE="$RUNDIR/audio.yielded"; ALERTLOCK="$RUNDIR/alert.lock"
LOGFILE="$RUNDIR/audio.log"; PIDFILE="$RUNDIR/audio.pid"
PULSECAPS='audio/x-raw,format=S16LE,rate=44100,channels=2'
PIPELINE_TOTAL=5
OOM_RESET=':; '
export DATADIR RUNDIR QWANT QLIST QIDX QREQ QPIDF QSTART QPIPE QPAUSE QEND QLOCK YIELDFILE ALERTLOCK LOGFILE PIDFILE

mkdir -p "$T/bin"
# gst stub: records its pipeline args; the surah file (001.mp3, full or seek) plays
# "long", the per-ayah files end quickly so the walk advances
cat > "$T/bin/gst-launch-1.0" <<'STUB'
#!/bin/sh
echo "PLAY $*" >> "$QPLAYLOG"
d=3
case "$*" in *001.mp3*) d=60 ;; esac
sleep "$d"
STUB
chmod +x "$T/bin/gst-launch-1.0"
# curl stub: a seek range request is logged, then holds the pipe open like a long download
cat > "$T/bin/curl" <<'STUB'
#!/bin/sh
echo "CURL $*" >> "$QPLAYLOG"
sleep 60
STUB
chmod +x "$T/bin/curl"
cat > "$T/bin/gst-inspect-1.0" <<'STUB'
#!/bin/sh
case "$1" in mpg123audiodec) exit 0 ;; *) exit 1 ;; esac
STUB
chmod +x "$T/bin/gst-inspect-1.0"
PATH="$T/bin:$PATH"; export PATH
QPLAYLOG="$T/playlog"; : > "$QPLAYLOG"; export QPLAYLOG

find_pulse_dir() { echo ""; }
protect_oom() { :; }
# detach stdio: a command substitution otherwise waits on the background loop's pipe
daemon_spawn() { ( quran_loop ) >/dev/null 2>&1 & }
for fn in qwanted quran_running_pid kill_quran quran_mode quran_bitrate quran_url \
          quran_ayah_url quran_from_ms quran_ayah_total quran_ayah_at quran_pos_ms \
          quran_current_ayah quran_mark_pos quran_seek_cmd quran_spawn quran_loop \
          do_quran_play do_quran_stop do_quran_pause do_quran_jump do_quran_step \
          do_quran_status pipe_cmd pick_decoder player_bin valid_url kill_group \
          group_has_player alive log_msg; do
    . "$T/fn.$fn.sh"
done

# 1) playlist parsing (surah mode: mode+bitrate, url, per-ayah fromMs)
printf 'surah 128000\nhttps://quran.test/001.mp3\n0\n5000\n12000\n' > "$QLIST"
ok "mode parsed" "$(quran_mode)" "surah 128000"
ok "bitrate parsed" "$(quran_bitrate)" "128000"
ok "surah url parsed" "$(quran_url)" "https://quran.test/001.mp3"
ok "ayah 2 fromMs" "$(quran_from_ms 2)" "5000"
ok "surah ayah total" "$(quran_ayah_total)" "3"

# 2) ayah located from the position through the timings
ok "pos 0 is ayah 1" "$(quran_ayah_at 0)" "1"
ok "pos 4999 still ayah 1" "$(quran_ayah_at 4999)" "1"
ok "pos 5000 is ayah 2" "$(quran_ayah_at 5000)" "2"
ok "pos past the end stays at the last ayah" "$(quran_ayah_at 99999999)" "3"

# 3) command validation
out=$(rm -f "$QLIST"; do_quran_play); ok "play without a playlist refuses" "$out" "NOPLAYLIST"
out=$(do_quran_jump abc 2>&1); ok "non-numeric jump refuses" "$out" "BADAYAH"
out=$(do_quran_jump 0 2>&1); ok "jump below 1 refuses" "$out" "BADAYAH"
out=$(do_quran_stop); ok "stop answers" "$out" "QURAN_STOPPED"
out=$(do_quran_status); ok "status when idle" "$out" "QURAN_STOPPED"

# 4) surah mode: one pipeline for the file, a jump reopens at the ayah's byte offset
printf 'surah 128000\nhttps://quran.test/001.mp3\n0\n5000\n15000\n' > "$QLIST"
echo 1 > "$QIDX"
out=$(do_quran_play); ok "surah play starts" "$out" "QURAN_OK"
sleep 4
n=$(grep -c "^PLAY " "$QPLAYLOG"); ok "one pipeline spawned" "$n" "1"
grep -q "souphttpsrc location=https://quran.test/001.mp3" "$QPLAYLOG"; ok "the whole file plays gapless" "$?" "0"
st=$(do_quran_status); case "$st" in QURAN_PLAYING\ 1*) r=ok ;; *) r="$st" ;; esac
ok "status reports ayah 1 while the head plays" "$r" "ok"
out=$(do_quran_jump 3); ok "jump accepted" "$out" "QURAN_JUMP 3"
sleep 7
# ayah 3 at 15000ms, 128000 bit/s -> byte 240000
grep -q "CURL.*-r 240000- https://quran.test/001.mp3" "$QPLAYLOG"; ok "jump reopens at the ayah byte offset" "$?" "0"
grep -q "fdsrc" "$QPLAYLOG"; ok "the seek stream feeds fdsrc" "$?" "0"
st=$(do_quran_status); case "$st" in QURAN_PLAYING\ 3*) r=ok ;; *) r="$st" ;; esac
ok "status follows the jumped ayah" "$r" "ok"
do_quran_stop >/dev/null
sleep 1
[ ! -f "$QWANT" ]; ok "stop clears wanted" "$?" "0"

# 5) ayah mode: files are walked in order, the index advances, the end is signalled
printf 'ayah\nhttps://quran.test/a1.mp3\nhttps://quran.test/a2.mp3\nhttps://quran.test/a3.mp3\n' > "$QLIST"
rm -f "$QEND"; echo 1 > "$QIDX"; : > "$QPLAYLOG"
out=$(do_quran_play); ok "ayah play starts" "$out" "QURAN_OK"
i=0; while [ $i -lt 20 ] && [ ! -f "$QEND" ]; do sleep 1; i=$((i+1)); done
[ -f "$QEND" ]; ok "the playlist ends with the ended marker" "$?" "0"
n=$(grep -c "^PLAY " "$QPLAYLOG"); ok "all three ayah files played" "$n" "3"
grep -q "a2.mp3" "$QPLAYLOG"; ok "the middle ayah played in order" "$?" "0"
[ ! -f "$QWANT" ]; ok "wanted cleared at the end" "$?" "0"
out=$(do_quran_status); ok "status reports ended" "$out" "QURAN_ENDED"

# 6) next/prev step from the live ayah
printf 'ayah\nhttps://quran.test/a1.mp3\nhttps://quran.test/a2.mp3\n' > "$QLIST"
echo 2 > "$QIDX"; : > "$QWANT"
out=$(do_quran_step -1); ok "prev steps back one ayah" "$out" "QURAN_JUMP 1"
rm -f "$QREQ" "$QWANT"

echo "pass=$PASS fail=$FAIL"
[ "$FAIL" = 0 ]
