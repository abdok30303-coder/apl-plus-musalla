package com.instinct.ezcam;

/** Off-phone test of the gate that decides what may leave the phone. */
public class FilterTest {
    static int pass = 0, fail = 0;
    static final String PKG = "com.ezviz";
    static final int ONGOING = 0x2;
    static final String SERVICE = "service";

    static void check(String name, boolean cond, String detail) {
        if (cond) { pass++; System.out.println("PASS  " + name); }
        else { fail++; System.out.println("FAIL  " + name + "  ->  " + detail); }
    }

    static String skip(String pkg, int flags, String cat, String title, String text) {
        return Filter.skip(PKG, true, pkg, flags, ONGOING, cat, SERVICE, title, text);
    }

    static String skipOff(String pkg, String title, String text) {
        return Filter.skip(PKG, false, pkg, 0, ONGOING, null, SERVICE, title, text);
    }

    public static void main(String[] a) {
        check("another app's notification never leaves the phone",
                "another app".equals(skip("com.whatsapp", 0, null, "Sara", "hello")), "wrong reason");
        check("the camera app's alert passes the package check",
                skip(PKG, 0, null, "Front door", "Motion detected") == null, "was dropped");
        check("a running-state notification is dropped",
                "ongoing".equals(skip(PKG, ONGOING, null, "Front door", "Camera online")), "was not dropped");
        check("a service notification is dropped",
                "service".equals(skip(PKG, 0, SERVICE, "EZVIZ", "service running")), "was not dropped");
        check("an English verification code is dropped",
                "verification code".equals(skip(PKG, 0, null, "EZVIZ", "Your verification code is 482913")), "was not dropped");
        check("an Arabic verification code is dropped",
                "verification code".equals(skip(PKG, 0, null, "EZVIZ", "رمز التحقق 482913")), "was not dropped");
        check("a code word without digits is not treated as a code",
                skip(PKG, 0, null, "EZVIZ", "Camera code updated") == null, "was dropped");
        check("a time in the text is not treated as a code",
                skip(PKG, 0, null, "Front door", "Motion at 12:34") == null, "was dropped");
        check("an alert with no text still passes",
                skip(PKG, 0, null, "Front door", "") == null, "was dropped");
        check("an empty package setting blocks everything",
                Filter.skip("", true, PKG, 0, ONGOING, null, SERVICE, "a", "b") != null, "was allowed");
        check("the switch being off stops the very next notification",
                "switched off".equals(skipOff(PKG, "Front door", "Motion detected")), "was not stopped");
        check("a granted listener is recognised",
                Filter.listenerGranted("com.instinct.ezcam/com.instinct.ezcam.EzListener", "com.instinct.ezcam"), "not recognised");
        check("a listener listed among others is recognised",
                Filter.listenerGranted("com.other/com.other.S:com.instinct.ezcam/com.instinct.ezcam.EzListener", "com.instinct.ezcam"), "not recognised");
        check("a look-alike package does not count as granted",
                !Filter.listenerGranted("com.instinct.ezcam2/com.instinct.ezcam2.EzListener", "com.instinct.ezcam"), "counted wrongly");
        check("no listener granted reads as not granted",
                !Filter.listenerGranted(null, "com.instinct.ezcam") && !Filter.listenerGranted("", "com.instinct.ezcam"), "read as granted");
        check("another app's listener does not count",
                !Filter.listenerGranted("com.other/com.other.S", "com.instinct.ezcam"), "counted wrongly");
        System.out.println("\n" + pass + " passed, " + fail + " failed");
        System.exit(fail == 0 ? 0 : 1);
    }
}
