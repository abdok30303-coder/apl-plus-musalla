#!/bin/sh
# sh tests/daemon-guard.sh - the persistence guard: launcher relaunch is foreground-guarded,
# AirPlay keep-off re-disables without ever re-activating, uninstall wins over re-arm.
# Extracts the real functions from app/background/daemon.sh and stubs the TV primitives as
# shell functions (they win over PATH, so the daemon's own PATH export cannot shadow them).
cd "$(dirname "$0")/.." || exit 1
T=$(mktemp -d); D=app/background/daemon.sh
CALLS=$T/calls; : > "$CALLS"
for fn in guard_event guard_log_once app_proc_alive airplay_pids airplay_deactivate_pkgs \
          guard_check guard_alive start_guard install_boot_unit \
          do_guard_status do_guard_uninstall do_guard_enable \
          do_airplay_on do_airplay_off do_airplay_status; do
    awk -v f="$fn" 'index($0, f"()")==1, /^}/' $D >> $T/fns.sh
done
for fn in guard_event guard_log_once app_proc_alive airplay_pids airplay_deactivate_pkgs \
          guard_check start_guard do_guard_status do_guard_uninstall do_guard_enable \
          do_airplay_on do_airplay_off do_airplay_status; do
    grep -q "^$fn()" $T/fns.sh || { echo "FAIL: $fn not extracted"; exit 1; }
done

DATADIR=$T/data; RUNDIR=$T/run; mkdir -p "$DATADIR" "$RUNDIR"
GUARDPID="$DATADIR/guard.pid"; GUARDLOCK="$RUNDIR/guard.lock"; GUARDBEAT="$DATADIR/guard.beat"
GUARDSTATE="$DATADIR/guard-events.log"; GUARDOFF="$DATADIR/guard.disabled"; GUARDLAST="$RUNDIR/guard.last"
GUARDUNITDIR="$T/unit"; GUARDUNIT="$GUARDUNITDIR/apl-guard.service"; GUARDWATCH="$T/apl-guard-watch.sh"
AIRPLAYOFF="$DATADIR/airplay-off.enabled"
KEEPERPID="$DATADIR/alert-keeper.pid"; SUPFILE="$RUNDIR/audio.sup"
export DATADIR RUNDIR GUARDPID GUARDLOCK GUARDBEAT GUARDSTATE GUARDOFF GUARDLAST GUARDUNITDIR GUARDUNIT GUARDWATCH AIRPLAYOFF KEEPERPID SUPFILE CALLS

# ---- TV primitive stubs (shell functions beat PATH lookups) ----
ps() {  # PS_MODE: both|nohome|none ; AIRPLAY=1 adds a live airplay-service
    case "$PS_MODE" in
      both)   echo "  101 /opt/usr/apps/APLMusalla/bin/APLMusalla.Home"
              echo "  102 /opt/usr/apps/APLMusalla/bin/APLMusalla.Bridge" ;;
      nohome) echo "  102 /opt/usr/apps/APLMusalla/bin/APLMusalla.Bridge" ;;
      none)   : ;;
    esac
    [ "$AIRPLAY" = 1 ] && echo "  555 /usr/bin/airplay-service --daemon"
}
vconftool() { [ -n "$FG" ] && echo "$FG" || echo "Error: no value"; }
app_launcher() { echo "app_launcher $*" >> "$CALLS"; }
pkgcmd() { echo "pkgcmd $*" >> "$CALLS"; }
is_hdmi_fg() { [ "$HDMI" = 1 ]; }
foreground_app_read() { [ -n "$FG" ] && printf '%s' "$FG" || return 1; }
keeper_needed() { return 1; }
keeper_alive() { return 1; }
start_keeper() { echo "start_keeper" >> "$CALLS"; }
app_uninstalled() { return 1; }
alive() { [ -n "$1" ] && [ -d "/proc/$1" ]; }
daemon_spawn() { echo "daemon_spawn $*" >> "$CALLS"; return 0; }
log_msg() { :; }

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

# 10) uninstall wins over re-arm: disable file first, guard-arm spawns nothing
do_guard_uninstall >/dev/null
[ -f "$GUARDOFF" ]; chk "uninstall writes the disable file first" $?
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

rm -rf $T
exit $bad
