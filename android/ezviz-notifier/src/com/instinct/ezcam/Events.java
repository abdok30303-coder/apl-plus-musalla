package com.instinct.ezcam;

import java.util.HashSet;
import java.util.Set;

/**
 * Which EZVIZ cloud alarm types may reach the TV.
 *
 * The owner's rule: any camera event - motion, human detection, alarm, intrusion, doorbell -
 * and nothing administrative. The type numbers come from the EZVIZ Open Platform alarm list
 * (open.ys7.com/help/en/480); the ones that mean "something happened in front of the camera"
 * are allowed, and everything else is dropped, including types this list has never seen.
 *
 * Kept apart from Android so it can be tested off the phone.
 */
public final class Events {
    private Events() {}

    /** Camera events: what the card is for. */
    private static final Set<Integer> ALLOWED = new HashSet<Integer>();
    /** Administrative types, named so a reader can see they were considered, not forgotten. */
    private static final Set<Integer> ADMIN = new HashSet<Integer>();

    static {
        // motion, PIR, human/face, intrusion, doorbell, line crossing, region in/out
        ALLOWED.add(10000);   // PIR event
        ALLOWED.add(10002);   // motion detection alarm
        ALLOWED.add(10010);   // PIR alarm
        ALLOWED.add(10011);   // video tampering (someone covering the lens is an event)
        ALLOWED.add(10013);   // line crossing
        ALLOWED.add(10014);   // intrusion
        ALLOWED.add(10015);   // face detection
        ALLOWED.add(10016);   // door bell ring
        ALLOWED.add(10018);   // curtain alarm
        ALLOWED.add(10020);   // scene change
        ALLOWED.add(10022);   // audio exception
        ALLOWED.add(10023);   // unattended baggage
        ALLOWED.add(10024);   // object removal
        ALLOWED.add(10025);   // illegal parking
        ALLOWED.add(10026);   // people gathering
        ALLOWED.add(10027);   // loitering
        ALLOWED.add(10028);   // fast moving
        ALLOWED.add(10029);   // region entrance
        ALLOWED.add(10030);   // region exiting
        ALLOWED.add(10033);   // intrusion alarm
        ALLOWED.add(10035);   // baby motion
        ALLOWED.add(12000);   // motion detection (detector family)
        ALLOWED.add(12002);   // video tampering (detector family)
        ALLOWED.add(12003);   // instant zone
        ALLOWED.add(12005);   // 24h voiced zone
        ALLOWED.add(12007);   // delay zone
        ALLOWED.add(12009);   // internal delayed
        ALLOWED.add(12011);   // fire arming zone
        ALLOWED.add(12013);   // behaviour analysis
        ALLOWED.add(12015);   // 24h non-voiced zone
        ALLOWED.add(12017);   // 24h aux zone
        ALLOWED.add(12019);   // 24h shock zone
        ALLOWED.add(12021);   // sensor tampered
        ALLOWED.add(12023);   // soft zone emergency
        ALLOWED.add(12024);   // soft zone fire
        ALLOWED.add(12025);   // soft zone bandit
        ALLOWED.add(12026);   // duress
        ALLOWED.add(12027);   // device tampering
        ALLOWED.add(12028);   // device tampering recovered
        ALLOWED.add(12029);   // AC power off (the camera lost power: an event worth seeing)
        ALLOWED.add(12120);   // door abnormally open

        // administrative: connection, power back, battery, storage, updates, arming housekeeping
        ADMIN.add(40002);     // connectivity
        ADMIN.add(12001);     // video loss
        ADMIN.add(12030);     // AC power on
        ADMIN.add(12031);     // low battery
        ADMIN.add(12032);     // battery recovered
        ADMIN.add(10032);     // low battery (camera family)
        ADMIN.add(12043);     // wireless network exception
        ADMIN.add(12044);     // wireless network recovery
        ADMIN.add(12045);     // SIM exception
        ADMIN.add(12046);     // SIM recovery
        ADMIN.add(12047);     // control panel reset
        ADMIN.add(12048);     // disarm
        ADMIN.add(12049);     // arm
        ADMIN.add(12050);     // auto disarm
        ADMIN.add(12051);     // auto arm
        ADMIN.add(12052);     // clear alarm
        ADMIN.add(12056);     // stay arm
        ADMIN.add(12057);     // forced arm
        ADMIN.add(12058);     // bypass
        ADMIN.add(12059);     // bypass recovery
        ADMIN.add(12062);     // manual test report
        ADMIN.add(12063);     // scheduled test report
        ADMIN.add(12082);     // IP conflict
        ADMIN.add(12083);     // normal IP
        ADMIN.add(12084);     // network disconnected
        ADMIN.add(12085);     // normal network
        ADMIN.add(12086);     // motion detection stopped
        ADMIN.add(12087);     // tampering stopped
        ADMIN.add(12088);     // video signal recovered
        ADMIN.add(12093);     // HDD full
        ADMIN.add(12094);     // free HDD
        ADMIN.add(12095);     // HDD error
        ADMIN.add(12096);     // HDD recovered
        ADMIN.add(12097);     // uploading picture failed
        ADMIN.add(12098);     // detector offline
        ADMIN.add(12099);     // detector online
        ADMIN.add(12100);     // detector battery low
        ADMIN.add(12101);     // detector battery ok
        ADMIN.add(12104);     // wi-fi exception
        ADMIN.add(12106);     // RF exception
        ADMIN.add(12107);     // RF recovered
        ADMIN.add(12116);     // network disconnected
        ADMIN.add(12117);     // network connected
        ADMIN.add(12118);     // device power on
        ADMIN.add(12119);     // device power off
    }

    /** True when this alarm type is a camera event the owner wants on the screen. */
    public static boolean camera(int alarmType) {
        if (ADMIN.contains(alarmType)) return false;
        return ALLOWED.contains(alarmType);
    }

    /** The word shown on the card for this type, so the card says what happened. */
    public static String label(int alarmType) {
        switch (alarmType) {
            case 10015: return "Human detected";
            case 10016: return "Doorbell";
            case 10013: case 10029: case 10030: return "Someone crossed";
            case 10014: case 10033: return "Intrusion";
            case 10000: case 10010: return "PIR";
            case 10011: case 12002: case 12021: case 12027: return "Camera tampering";
            case 10022: return "Sound detected";
            case 12029: return "Camera lost power";
            case 12120: return "Door open";
            default: return "Motion detected";
        }
    }
}
