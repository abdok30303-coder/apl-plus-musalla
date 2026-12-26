import com.instinct.ezcam.Filter;

/** The decision that decides whether a notification may become a card on the TV. */
public class FilterTest {
    static int pass = 0, fail = 0;
    static void check(String name, boolean ok, Object d) {
        if (ok) { pass++; System.out.println("PASS  " + name); }
        else { fail++; System.out.println("FAIL  " + name + "  ->  " + d); }
    }
    static final int ONGOING = 0x02;
    static String d(String want, String pkg, int flags, String cat, String title, String text) {
        return Filter.skip(want, true, pkg, flags, ONGOING, cat, "service", title, text);
    }
    public static void main(String[] a) {
        String want = "com.ezviz";
        check("the camera app is let through", d(want, "com.ezviz", 0, "msg", "Front balcony", "Motion detected") == null, "");
        check("a camera app under another name is let through by its words",
                d(want, "com.hikvision.ezvizapp", 0, "msg", "Camera", "Human detected") == null, "");
        check("Arabic words count too", d(want, "com.ezviz.lite", 0, "msg", "كاميرا", "حركة") == null, "");
        check("a chat app is never let through, even with the words",
                "another app".equals(d(want, "org.telegram", 0, "msg", "look", "the camera works")), "telegram");
        check("another app with nothing to do with cameras is dropped",
                "another app".equals(d(want, "com.samsung.android.app.routines", 0, "msg", "Good morning", "7:00")), "routines");
        check("our own notification is dropped", "another app".equals(d("com.ezviz", "com.instinct.ezcam", 0, "service", "Watching", "x")), "self");
        check("the switch off stops everything", "switched off".equals(Filter.skip(want, false, "com.ezviz", 0, ONGOING, "msg", "service", "Camera", "Motion")), "off");
        check("an ongoing notification is not an alert", "ongoing".equals(d(want, "com.ezviz", ONGOING, "msg", "Camera", "Motion")), "ongoing");
        check("a service notification is not an alert", "service".equals(d(want, "com.ezviz", 0, "service", "Camera", "Motion")), "service");
        check("a verification code never leaves", "verification code".equals(d(want, "com.ezviz", 0, "msg", "EZVIZ", "Your code 483920")), "otp");
        check("camera words are recognised in Arabic and English",
                Filter.looksLikeCamera("كاميرا", "حركة") && Filter.looksLikeCamera("Camera", "motion detected"), "");
        check("an ordinary message is not camera-ish", !Filter.looksLikeCamera("Dinner", "at 8?"), "");
        check("a list of packages is read", Filter.wanted("com.ezviz, com.ezviz.lite", "com.ezviz.lite"), "");
        System.out.println((fail > 0 ? "FAIL " : "") + "filter: " + pass + " passed, " + fail + " failed");
        System.exit(fail > 0 ? 1 : 0);
    }
}
