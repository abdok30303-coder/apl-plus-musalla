#!/bin/sh
# sh tests/daemon-sample-route.sh - play_pulse_sample must return 1 when no new sink input appears, 0 when one does
cd "$(dirname "$0")/.." || exit 1
T=$(mktemp -d); LOGFILE=$T/log; : > "$LOGFILE"
awk '/^play_pulse_sample\(\)/,/^}/' app/background/daemon.sh > $T/fn.sh
[ -s $T/fn.sh ] || { echo "FAIL: function not found"; exit 1; }
mkdir $T/bin; wav=$T/a.wav; head -c 5000 /dev/zero > $wav
cat > $T/bin/pactl <<'P'
#!/bin/sh
case "$*" in
  "get-default-sink") echo hdmi_sink ;;
  "list short sinks") printf '0\thdmi_sink\tm\ts16\tSUSPENDED\n1\tspk\tm\ts16\tRUNNING\n' ;;
  "list short sink-inputs") [ -f "$STREAM_FLAG" ] && printf '5\t1\t2\t3\tx\n'; [ -f "$BASE_FLAG" ] && printf '9\t1\t2\t3\tx\n'; [ -f "$RADIO_END" ] && : ;;
  play-sample*) if [ "$PLAY_OK" = 1 ]; then ( sleep "${LATE:-0}"; : > "$STREAM_FLAG" ) & fi; exit 0 ;;
  "list sink-inputs") [ -f "$STREAM_FLAG" ] && [ "$NAMED" = 1 ] && echo 'media.name = "apl-alert"'; exit 0 ;;
  *) exit 0 ;;
esac
P
chmod +x $T/bin/pactl; PATH=$T/bin:$PATH
find_pulse_dir_fast() { echo "$T"; }; pick_timeout() { PTMO=""; }; log_msg() { echo "$*" >> "$LOGFILE"; }
. $T/fn.sh
export STREAM_FLAG=$T/stream BASE_FLAG=$T/base
bad=0
PLAY_OK=0 play_pulse_sample $wav; r=$?; [ $r -eq 1 ] && echo "ok   no new stream -> route fails (falls to next)" || { echo "FAIL no stream rc=$r"; bad=1; }
grep -q "produced no stream" "$LOGFILE" || { echo "FAIL no log"; bad=1; }
grep -q "hdmi_sink=SUSPENDED" "$LOGFILE" && echo "ok   log names default sink and sink states" || { echo "FAIL sink log"; bad=1; }
rm -f $STREAM_FLAG; : > $BASE_FLAG
PLAY_OK=0 play_pulse_sample $wav; r=$?; [ $r -eq 1 ] && echo "ok   another app's stream does not count as ours" || { echo "FAIL baseline rc=$r"; bad=1; }
rm -f $BASE_FLAG
# stream appears late (0.6 s): found by the 200 ms looks, route succeeds, sound is not started twice
rm -f $STREAM_FLAG; sed -i 's/^    sleep "\$secs"/    sleep 0/' $T/fn.sh; . $T/fn.sh
PLAY_OK=1 LATE=0.6 play_pulse_sample $wav; r=$?; [ $r -eq 0 ] && echo "ok   stream that shows up late is still found" || { echo "FAIL late rc=$r"; bad=1; }
# another app's stream (id 9) exists before and ends while ours (id 5) starts: ours is a new id, so it counts
rm -f $STREAM_FLAG; : > $BASE_FLAG
( sleep 0.3; rm -f $BASE_FLAG ) &
PLAY_OK=1 LATE=0.4 play_pulse_sample $wav; r=$?; [ $r -eq 0 ] && echo "ok   other stream ending does not hide ours" || { echo "FAIL radio-end rc=$r"; bad=1; }
rm -f $BASE_FLAG $STREAM_FLAG
sed -i 's/^    sleep "\$secs"/    sleep 0/' $T/fn.sh; . $T/fn.sh
PLAY_OK=1 play_pulse_sample $wav; r=$?; [ $r -eq 0 ] && echo "ok   stream appears -> route succeeds" || { echo "FAIL stream rc=$r"; bad=1; }
rm -rf $T; exit $bad
