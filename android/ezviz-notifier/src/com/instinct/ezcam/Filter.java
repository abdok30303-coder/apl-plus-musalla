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

    private Filter() {}

    /** Null means "send it"; otherwise the reason it is dropped. */
    public static String skip(String wantPkg, boolean enabled, String pkg, int flags, int ongoingFlag,
                              String category, String serviceCategory, String title, String text) {
        if (!enabled) return "switched off";
        if (wantPkg == null || wantPkg.isEmpty()) return "no package set";
        if (!wantPkg.equals(pkg)) return "another app";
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
