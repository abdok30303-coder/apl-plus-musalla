#!/bin/sh
# sh tests/daemon-guard.sh - the persistence guard: launcher relaunch is foreground-guarded,
# AirPlay keep-off re-disables without ever re-activating, uninstall wins over re-arm.
# Extracts the real functions from app/background/daemon.sh and stubs the TV primitives as
# shell functions (they win over PATH, so the daemon's own PATH export cannot shadow them).
cd "$(dirname "$0")/.." || exit 1
T=$(mktemp -d); D=app/background/daemon.sh
CALLS=$T/calls; : > "$CALLS"
for fn in guard_event guard_mark_bad guard_mark_ok app_proc_alive app_ui_alive oom_child \
          airplay_pids airplay_deactivate_pkgs \
          guard_check launcher_transition guard_alive start_guard install_boot_unit \
          do_guard_status do_guard_uninstall do_guard_enable \
          do_airplay_on do_airplay_off do_airplay_status do_airplay_restore; do
    awk -v f="$fn" 'index($0, f"()")==1, /^}/' $D >> $T/fns.sh
done
for fn in guard_event guard_mark_bad guard_mark_ok app_proc_alive app_ui_alive oom_child \
          airplay_pids airplay_deactivate_pkgs \
          guard_check launcher_transition start_guard do_guard_status do_guard_uninstall do_guard_enable \
          do_airplay_on do_airplay_off do_airplay_status do_airplay_restore; do
    grep -q "^$fn()" $T/fns.sh || { echo "FAIL: $fn not extracted"; exit 1; }
done

DATADIR=$T/data; RUNDIR=$T/run; mkdir -p "$DATADIR" "$RUNDIR"
GUARDPID="$DATADIR/guard.pid"; GUARDLOCK="$RUNDIR/guard.lock"; GUARDBEAT="$DATADIR/guard.beat"
GUARDSTATE="$DATADIR/guard-events.log"; GUARDOFF="$DATADIR/guard.disabled"
GUARDUNITDIR="$T/unit"; GUARDUNIT="$GUARDUNITDIR/apl-guard.service"; GUARDWATCH="$T/apl-guard-watch.sh"
AIRPLAYOFF="$DATADIR/airplay-off.enabled"; AIRPLAYWEDIS="$DATADIR/airplay.we-disabled"
KEEPERPID="$DATADIR/alert-keeper.pid"; SUPFILE="$RUNDIR/audio.sup"
export DATADIR RUNDIR GUARDPID GUARDLOCK GUARDBEAT GUARDSTATE GUARDOFF GUARDUNITDIR GUARDUNIT GUARDWATCH AIRPLAYOFF AIRPLAYWEDIS KEEPERPID SUPFILE CALLS

# ---- TV primitive stubs (shell functions beat PATH lookups) ----
ps() {  # PS_MODE: both|nohome|none ; AIRPLAY=1 adds a live airplay-service
    case "$PS_MODE" in
      both)   echo "  101 /opt/usr/apps/APLMusalla/bin/APLMusalla.Home"
              echo "  102 /opt/usr/apps/APLMusalla/bin/APLMusalla.Bridge" ;;
      nohome) echo "  102 /opt/usr/apps/APLMusalla/bin/APLMusalla.Bridge" ;;
      wrap)   echo "  210 sh -c export PULSE_PROP=media.role=event application.name=APL_Launcher application.id=APLMusalla.Home; paplay /tmp/a.wav" ;;
      none)   : ;;
    esac
    [ "$AIRPLAY" = 1 ] && echo "  555 /usr/bin/airplay-service --daemon"
}
vconftool() { [ -n "$FG" ] && echo "$FG" || echo "Error: no value"; }
# app_launcher must be a PATH binary, not a shell function: the relaunch path execs it
# through the real oom_child, and dash cannot exec a shell function.
mkdir -p "$T/bin"
# the log path is baked into the script, not read from the environment: a stub call that
# runs with CALLS unset would be silently unrecorded and the greps below would pass blind
cat > "$T/bin/app_launcher" <<STUB
#!/bin/sh
echo "app_launcher \$*" >> "$CALLS" || { echo "STUB-UNRECORDED \$*" >&2; exit 1; }
STUB
chmod +x "$T/bin/app_launcher"
PATH="$T/bin:$PATH"; export PATH
pkgcmd() { echo "pkgcmd $*" >> "$CALLS"
    case "$PKGFAIL" in
      1)   return 1 ;;
      wgt) case "$*" in *"-t wgt"*) return 1 ;; esac ;;
    esac
    return 0; }
is_hdmi_fg() { [ "$HDMI" = 1 ]; }
FGN=0
foreground_app_read() {
    # Command substitution runs this in a subshell, so the read counter lives in a file.
    FGN=$(( $(cat "$T/fgn" 2>/dev/null || echo 0) + 1 )); echo "$FGN" > "$T/fgn"
    local v="$FG"
    [ "$FGN" -gt 1 ] && [ "${FG2+x}" = x ] && v="$FG2"
    [ -n "$v" ] && printf '%s' "$v" || return 1
}
keeper_needed() { return 1; }
keeper_alive() { return 1; }
start_keeper() { echo "start_keeper" >> "$CALLS"; }
app_uninstalled() { return 1; }
alive() { [ -n "$1" ] && [ -d "/proc/$1" ]; }
daemon_spawn() { echo "daemon_spawn $*" >> "$CALLS"; return 0; }
log_msg() { :; }
sleep() { :; }
FG2SET=   # when set, the second foreground read returns FG2 instead of FG
foreground_app_read_real() { :; }

. $T/fns.sh
bad=0
chk() { if [ "$2" = 0 ]; then echo "ok   $1"; else echo "FAIL $1"; bad=1; fi; }
not() { if [ "$2" = 0 ]; then echo "FAIL $1"; bad=1; else echo "ok   $1"; fi; }

# 1) launcher dead + another app in front -> held, never relaunched
PS_MODE=nohome FG=org.tizen.youtube HDMI=0 guard_check
grep -q "launcher-held why=foreground-busy fg=org.tizen.youtube" "$GUARDSTATE"; chk "launcher held when another app is in front" $?
grep -q "app_launcher -s APLMusalla.Home" "$CALLS"; not "no relaunch over a foreground app" $?

# 2) same pass again: held is logged once, not every 20 s
n1=$(grep -c "launcher-held" "$GUARDSTATE")
PS_MODE=nohome FG=org.tizen.youtube HDMI=0 guard_check
n2=$(grep -c "launcher-held" "$GUARDSTATE")
[ "$n1" = "$n2" ]; chk "held event is deduplicated" $?

# 3) launcher dead + HDMI in front -> held, never relaunched
PS_MODE=nohome FG= HDMI=1 guard_check
grep -q "launcher-held why=hdmi-foreground" "$GUARDSTATE"; chk "launcher held on HDMI" $?
grep -q "app_launcher -s APLMusalla.Home" "$CALLS"; not "no relaunch over HDMI" $?

# 4) launcher dead + nothing intended in front -> relaunched and logged
PS_MODE=nohome FG= HDMI=0 guard_check
grep -q "app_launcher -s APLMusalla.Home" "$CALLS"; chk "relaunch when the foreground is empty" $?
grep -q "launcher-relaunched" "$GUARDSTATE"; chk "relaunch is logged" $?

# 5) Samsung home in front (the launcher was swiped away) -> relaunched, screen was already home
PS_MODE=nohome FG=org.tizen.coba.newhome HDMI=0 guard_check
grep -q "app_launcher -s APLMusalla.Home" "$CALLS"; chk "relaunch over Samsung home" $?

# 6) bridge service dead -> restarted headless (never touches the screen)
: > "$CALLS"
PS_MODE=none FG=org.tizen.youtube HDMI=0 guard_check
grep -q "app_launcher -s APLMusalla.Bridge" "$CALLS"; chk "bridge service restarted when missing" $?

# 7) AirPlay keep-off: found running -> deactivated and killed, event logged
: > "$CALLS"
do_airplay_on >/dev/null
[ -f "$AIRPLAYOFF" ]; chk "keep-off flag created" $?
grep -q "pkgcmd -D -t tpk -n com.samsung.tv.airplay-app --global" "$CALLS"; chk "enabling deactivates the package once" $?
grep -q "pkgcmd -D -t wgt -n NRi6kdBYJ0 --global" "$CALLS"; chk "enabling deactivates the AirPlay web app too" $?
[ -f "$AIRPLAYWEDIS" ]; chk "our disable leaves the we-disabled marker" $?
rm -f "$AIRPLAYWEDIS"; : > "$CALLS"
PKGFAIL=wgt do_airplay_on >/dev/null; unset PKGFAIL
[ -f "$AIRPLAYWEDIS" ]; chk "a missing widget package does not block the marker (tpk is what counts)" $?
grep -q "airplay-widget-disable-failed" "$GUARDSTATE"; chk "the widget failure is logged on its own" $?
: > "$CALLS"
PS_MODE=both AIRPLAY=1 FG= HDMI=0 guard_check
grep -q "pkgcmd -k -n com.samsung.tv.airplay-app" "$CALLS"; chk "a live AirPlay is killed" $?
grep -q "pkgcmd -D -t tpk -n com.samsung.tv.airplay-app" "$CALLS"; chk "a live AirPlay is deactivated again" $?
grep -q "airplay-redisabled why=found-running" "$GUARDSTATE"; chk "re-disable is logged" $?

# 8) turning the option off leaves AirPlay exactly as it is: no re-activation
: > "$CALLS"
do_airplay_off >/dev/null
[ ! -f "$AIRPLAYOFF" ]; chk "keep-off flag removed" $?
grep -q "pkgcmd -A" "$CALLS"; not "option off never re-activates AirPlay" $?

# 9) flag off -> a live AirPlay is nobody's business
: > "$CALLS"
PS_MODE=both AIRPLAY=1 FG= HDMI=0 guard_check
grep -q "pkgcmd" "$CALLS"; not "no AirPlay command while the option is off" $?

# 9b) a player wrapper must not fool the launcher check (Claude 1: application.id in PULSE_PROP)
: > "$CALLS"
echo 0 > "$T/fgn"; PS_MODE=wrap FG= HDMI=0 guard_check
grep -q "app_launcher -s APLMusalla.Home" "$CALLS"; chk "wrapper args are not a living launcher (relaunch happens)" $?
out=$(PS_MODE=wrap do_guard_status)
echo "$out" | grep -q "launcher=0"; chk "status reports the launcher dead under a wrapper" $?
PS_MODE=wrap app_proc_alive "APLMusalla.Home"; chk "loose bridge-style match would have matched (bug proven on old logic)" $?
PS_MODE=wrap app_ui_alive; not "strict UI match stays dead under a wrapper" $?

# 9c) mid-transition empty read: a second read that finds a real app blocks the relaunch
: > "$CALLS"
echo 0 > "$T/fgn"; PS_MODE=nohome FG= FG2=com.google.youtube HDMI=0 guard_check
grep -q "app_launcher -s APLMusalla.Home" "$CALLS"; not "no relaunch when the second read finds a real app" $?
grep -q "launcher-held why=foreground-busy fg=com.google.youtube" "$GUARDSTATE"; chk "the conflicting second read is logged as held" $?
unset FG2

# 9d) recovery is logged once, and a repeated outage stays quiet
: > "$GUARDSTATE"
echo 0 > "$T/fgn"; PS_MODE=none FG= HDMI=0 guard_check
echo 0 > "$T/fgn"; PS_MODE=none FG= HDMI=0 guard_check
n=$(grep -c "bridge-restarted" "$GUARDSTATE")
[ "$n" = "1" ]; chk "a standing bridge outage logs once, not every pass" $?
echo 0 > "$T/fgn"; PS_MODE=both FG= HDMI=0 guard_check
grep -q "bridge-back" "$GUARDSTATE"; chk "a real recovery is logged" $?
echo 0 > "$T/fgn"; PS_MODE=none FG= HDMI=0 guard_check
n=$(grep -c "bridge-restarted" "$GUARDSTATE")
[ "$n" = "2" ]; chk "a new outage after recovery logs again" $?

# 9e) explicit restore command: both packages re-activated, logged
: > "$CALLS"
do_airplay_restore >/dev/null
grep -q "pkgcmd -A -t tpk -n com.samsung.tv.airplay-app --global" "$CALLS"; chk "restore re-activates the AirPlay package" $?
grep -q "pkgcmd -A -t wgt -n NRi6kdBYJ0 --global" "$CALLS"; chk "restore re-activates the AirPlay web app" $?
grep -q "airplay-restored why=user-restore" "$GUARDSTATE"; chk "restore is logged" $?
[ ! -f "$AIRPLAYWEDIS" ]; chk "a successful restore clears the marker" $?
: > "$AIRPLAYWEDIS"; : > "$GUARDSTATE"
PKGFAIL=wgt do_airplay_restore >/dev/null; unset PKGFAIL
[ ! -f "$AIRPLAYWEDIS" ]; chk "restore clears the marker on tpk success even with the widget absent" $?
grep -q "airplay-restored why=user-restore widget_rc=1" "$GUARDSTATE"; chk "the widget's own status is in the restore event" $?
: > "$AIRPLAYWEDIS"; : > "$CALLS"
PKGFAIL=1 do_airplay_restore >/dev/null; unset PKGFAIL
grep -q "airplay-restore-failed why=user-restore rc=" "$GUARDSTATE"; chk "a failed restore is logged as failed, not restored" $?
[ -f "$AIRPLAYWEDIS" ]; chk "a failed restore keeps the marker" $?
rm -f "$AIRPLAYWEDIS"
n1=$(grep -c "airplay-restored" "$GUARDSTATE"); n2=$(grep -c "pkgcmd -A" "$CALLS")
[ "$n2" = "2" ]; chk "the failed restore still issued both commands" $?
# uninstall without our marker must NOT touch AirPlay (Samsung/user may have disabled it)
: > "$CALLS"
do_guard_uninstall >/dev/null
grep -q "pkgcmd -A" "$CALLS"; not "uninstall without our marker never re-activates AirPlay" $?
rm -f "$GUARDOFF"

# 10) uninstall wins over re-arm: disable file first, guard-arm spawns nothing
: > "$AIRPLAYWEDIS"
: > "$CALLS"
do_guard_uninstall >/dev/null
[ -f "$GUARDOFF" ]; chk "uninstall writes the disable file first" $?
grep -q "pkgcmd -A -t tpk -n com.samsung.tv.airplay-app --global" "$CALLS"; chk "uninstall restores the AirPlay package" $?
grep -q "pkgcmd -A -t wgt -n NRi6kdBYJ0 --global" "$CALLS"; chk "uninstall restores the AirPlay web app" $?
grep -q "airplay-restored why=uninstall" "$GUARDSTATE"; chk "the uninstall restore is logged" $?
out=$(guard_check; echo "rc=$?")
[ "$out" = "rc=1" ]; chk "guard_check refuses while disabled" $?
: > "$CALLS"
start_guard
grep -q "daemon_spawn _guard" "$CALLS"; not "start_guard honours the disable file" $?
grep -q "guard-uninstalled" "$GUARDSTATE"; chk "uninstall is logged" $?

# 11) enable re-arms and installs the boot unit
do_guard_enable >/dev/null
[ ! -f "$GUARDOFF" ]; chk "enable removes the disable file" $?
grep -q "daemon_spawn _guard" "$CALLS"; chk "enable spawns the guard" $?
[ -f "$GUARDUNIT" ]; chk "boot unit file written" $?
[ -f "$GUARDWATCH" ]; chk "boot watch script written" $?
grep -q "guard-arm" "$GUARDWATCH"; chk "watch script re-arms through guard-arm" $?
grep -q "^WantedBy=default.target" "$GUARDUNIT"; chk "unit is pulled in at boot" $?

# 12) status output carries the live state and the event log
echo $$ > "$GUARDPID"
out=$(do_guard_status)
case "$out" in *"GUARD_STATUS alive=1 "*oon* ) : ;; esac
echo "$out" | grep -q "GUARD_STATUS alive=1 pid=$$"; chk "status reports the live guard pid" $?
echo "$out" | grep -q "boot_unit=installed"; chk "status reports the boot unit" $?
echo "$out" | grep -q "GUARD_EVENTS_BEGIN"; chk "status carries the event log" $?
rm -f "$GUARDPID"

# 13) players never inherit the OOM protection of the guards
n=$(grep -c 'OOM_RESET' $D)
[ "$n" -ge 5 ]; chk "player spawns reset their own oom score ($n spots)" $?
n=$(grep -c '${OOM_RESET}exec' $D)
[ "$n" -eq 2 ]; chk "run_single_alert_cmd braces the reset (${OOM_RESET}exec x$n)" $?
grep -q '[$]OOM_RESETexec' $D; not "no bare \$OOM_RESETexec anywhere" $?
n=$(grep -c 'oom_child ' $D)
[ "$n" -ge 5 ]; chk "direct player spawns reset via oom_child ($n calls)" $?

# 14) oom_child relaunch calls must be subshell-wrapped (it execs, so a bare call
# inside the guard/remap loops would replace the loop with app_launcher)
bare=$(grep -n 'oom_child \(app_launcher\|/usr/bin/app_launcher\)' $D | grep -v '( oom_child' | wc -l)
if [ "$bare" != 0 ]; then echo "unwrapped at:"; grep -n 'oom_child \(app_launcher\|/usr/bin/app_launcher\)' $D | grep -v '( oom_child'; fi
[ "$bare" = 0 ]; chk "every oom_child app_launcher call is subshell-wrapped" $?

# 15) behavioral, with the REAL extracted oom_child and a real PATH binary:
# the caller loop stays alive after the relaunch, and the command really runs
: > "$CALLS"
GUARD_ALIVE_AFTER=0
sim_guard() {
    ( oom_child app_launcher -s APLMusalla.Home ) >/dev/null 2>&1 || true
    GUARD_ALIVE_AFTER=1
}
sim_guard
[ "$GUARD_ALIVE_AFTER" = 1 ]; chk "guard loop survives its own Home relaunch" $?
grep -q "app_launcher -s APLMusalla.Home" "$CALLS"; chk "the relaunch really ran through the real oom_child" $?
: > "$CALLS"
sim_remap() {
    ( oom_child app_launcher -s some.target ) >/dev/null 2>&1 || true
    echo "remap-still-running" >> "$CALLS"
}
sim_remap
grep -q "remap-still-running" "$CALLS"; chk "remap loop survives a remap" $?
grep -q "app_launcher -s some.target" "$CALLS"; chk "remap launch really ran through the real oom_child" $?

# 16) the keeper re-arms a dead guard even with the launcher page closed
awk -v f=keeper_loop 'index($0, f"()")==1, /^}/' $D > $T/fns2.sh
grep -q "^keeper_loop()" $T/fns2.sh || { echo "FAIL: keeper_loop not extracted"; bad=1; }
KEEPERBEAT="$DATADIR/alert-keeper.beat"; KEEPERLOCK="$RUNDIR/keeper.lock"
GUARDOFF=""; DAEMON_VER=test; export KEEPERBEAT KEEPERLOCK GUARDOFF DAEMON_VER
KN=0
keeper_needed() { KN=$((KN+1)); [ $KN -le 1 ]; }
daemon_pipe() { :; }
guard_alive() { return 1; }
start_guard() { echo "start_guard" >> "$CALLS"; }
protect_oom() { :; }
: > "$CALLS"
( . $T/fns2.sh; keeper_loop )
grep -q "start_guard" "$CALLS"; chk "keeper re-arms a dead guard" $?

# ---- v8.9.323: the launcher's own appearance and disappearance are written down ----
# The guard already reads the process table every pass; this line is what tells "the app was never started"
# from "it started and stayed behind the input". Stubbed both ways, and only a CHANGE is written.
LOGMSGS="$DATADIR/daemon.log"; export LOGMSGS
: > "$LOGMSGS"
rm -f "$DATADIR/launcher.state"   # the earlier passes already wrote it
APLUI=0; export APLUI
( . $T/fns.sh
  # the stubs come AFTER the source: fns.sh carries the real app_ui_alive, and it would win otherwise
  log_msg() { echo "$*" >> "$LOGMSGS"; }
  app_ui_alive() { [ "$APLUI" = "1" ]; }
  launcher_transition
  APLUI=1; launcher_transition; launcher_transition
  APLUI=0; launcher_transition )
grep -q "launcher-gone" "$LOGMSGS"; chk "the first pass records the app as gone" $?
grep -q "launcher-appeared" "$LOGMSGS"; chk "an app that starts is recorded once" $?
[ "$(grep -c launcher-appeared "$LOGMSGS")" = "1" ]; chk "and not again while it stays up" $?
[ "$(grep -c launcher-gone "$LOGMSGS")" = "2" ]; chk "and it is recorded gone again when it goes" $?
[ "$(cat "$DATADIR/launcher.state" 2>/dev/null)" = "0" ]; chk "the state file holds what was last seen" $?

rm -rf $T
exit $bad
