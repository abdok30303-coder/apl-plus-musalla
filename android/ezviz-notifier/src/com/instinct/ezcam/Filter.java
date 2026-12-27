package com.instinct.ezcam;

import java.util.regex.Pattern;

/**
 * The decision whether a notification may leave the phone. Kept apart from the Android
 * service so it can be tested off the phone: no Android class is touched here.
 *
 * Rules, in the order they are applied:
 *   0. the switch in the app must be on — turning it off stops the next notification,
 *   1. only the camera app's package is looked at — every other app stops here,
 *   2. a notification that marks a running state is not an alert,
 *   3. a verification code never leaves the phone,
 *   4. anything else goes to the TV.
 */
public final class Filter {
    private static final Pattern OTP = Pattern.compile(
            "(?i)(code|otp|verification|passcode|رمز|كود).{0,14}\\b\\d{4,8}\\b" +
            "|\\b\\d{4,8}\\b.{0,14}(code|otp|verification|passcode|رمز|كود)");

    /** Words that mark a notification as coming from a camera, used only for the log: an app
        whose package we did not expect still shows up with its own words. */
    private static final Pattern CAMERA = Pattern.compile(
            "(?i)(ezviz|camera|motion|detect|alarm|حركة|كاميرا|تصوير|إنذار)");

    /* Apps whose words are private conversations. A camera word inside one of these is not a
       camera alert, whatever it says: those are logged, never sent. */
    private static final String[] PRIVATE = {
            "com.telegram", "org.telegram", "com.whatsapp", "com.samsung.android.messaging",
            "com.google.android.apps.messaging", "com.instagram.android", "com.facebook.katana",
            "com.twitter.android", "com.snapchat.android", "com.viber.voip", "com.discord"
    };

    private Filter() {}

    static boolean privateApp(String pkg) {
        if (pkg == null) return false;
        for (String p : PRIVATE) if (pkg.startsWith(p)) return true;
        return false;
    }

    /** True when the words of a notification look like a camera's, whatever its package. */
    public static boolean looksLikeCamera(String title, String text) {
        return CAMERA.matcher((title == null ? "" : title) + " " + (text == null ? "" : text)).find();
    }

    /** Any of the packages the owner listed, separated by commas. */
    public static boolean wanted(String wantPkg, String pkg) {
        if (wantPkg == null || pkg == null) return false;
        for (String part : wantPkg.split("[,\\s]+")) {
            String p = part.trim();
            if (!p.isEmpty() && p.equals(pkg)) return true;
        }
        return false;
    }

    /** Null means "send it"; otherwise the reason it is dropped. */
    public static String skip(String wantPkg, boolean enabled, String pkg, int flags, int ongoingFlag,
                              String category, String serviceCategory, String title, String text) {
        if (!enabled) return "switched off";
        if (wantPkg == null || wantPkg.isEmpty()) return "no package set";
        if (!wanted(wantPkg, pkg)) {
            /* Not the package the owner named, but the words say camera: that is the camera app
               under a name we did not expect, and it is accepted (his 25 Dec report: no
               com.ezviz notification was ever seen). A conversation is never accepted. */
            if (looksLikeCamera(title, text) && !privateApp(pkg)) return null;
            return "another app";
        }
        if ((flags & ongoingFlag) != 0) return "ongoing";
        if (serviceCategory != null && serviceCategory.equals(category)) return "service";
        String all = (title == null ? "" : title) + " " + (text == null ? "" : text);
        if (OTP.matcher(all).find()) return "verification code";
        return null;
    }

    /**
     * Android reports the granted listeners as "pkg/pkg.Service:pkg2/pkg2.Service2".
     * Matching the package exactly keeps a look-alike ("com.instinct.ezcam2") out.
     */
    public static boolean listenerGranted(String flat, String pkg) {
        if (flat == null || flat.isEmpty() || pkg == null || pkg.isEmpty()) return false;
        for (String part : flat.split(":")) {
            String p = part.trim();
            if (p.equals(pkg + "/" + pkg + ".EzListener")) return true;
            if (p.startsWith(pkg + "/")) return true;
        }
        return false;
    }
}
