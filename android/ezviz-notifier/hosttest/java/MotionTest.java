import com.instinct.ezcam.MotionWatch;

/** The arithmetic that decides "the picture changed": no Android needed. */
public class MotionTest {
    static int pass = 0, fail = 0;
    static void check(String name, boolean ok, Object d) {
        if (ok) { pass++; System.out.println("PASS  " + name); }
        else { fail++; System.out.println("FAIL  " + name + "  ->  " + d); }
    }
    static int[] flat(int v) { int[] a = new int[48 * 48]; java.util.Arrays.fill(a, v); return a; }
    public static void main(String[] x) {
        check("the same picture is no change", MotionWatch.diff(flat(120), flat(120)) == 0, MotionWatch.diff(flat(120), flat(120)));
        check("light drifting is below the threshold", MotionWatch.diff(flat(120), flat(124)) < MotionWatch.THRESHOLD, MotionWatch.diff(flat(120), flat(124)));
        int[] dark = flat(30), bright = flat(180);
        check("a person filling the frame is above it", MotionWatch.diff(dark, bright) >= MotionWatch.THRESHOLD, MotionWatch.diff(dark, bright));
        int[] oneCell = flat(120); oneCell[0] = 250;
        check("one noisy cell is not motion", MotionWatch.diff(flat(120), oneCell) < MotionWatch.THRESHOLD, MotionWatch.diff(flat(120), oneCell));
        int[] half = flat(120); for (int i = 0; i < half.length / 2; i++) half[i] = 200;
        check("half the picture changing is motion", MotionWatch.changed(flat(120), half) >= MotionWatch.THRESHOLD, MotionWatch.changed(flat(120), half));
        check("a uniform brightening is not motion, however big", !MotionWatch.isMotion(flat(120), flat(200), MotionWatch.THRESHOLD), MotionWatch.changed(flat(120), flat(200)));
        int[] person = flat(120); for (int i = 0; i < 300; i++) person[i] = 200;
        check("a person is motion by the whole rule", MotionWatch.isMotion(flat(120), person, MotionWatch.THRESHOLD), MotionWatch.changed(flat(120), person));
        check("the same picture is not motion by the whole rule", !MotionWatch.isMotion(flat(120), flat(120), MotionWatch.THRESHOLD), "same");
        check("the mean is still reported for the screen", MotionWatch.diff(flat(120), flat(200)) == 80, MotionWatch.diff(flat(120), flat(200)));
        check("a missing picture changes nothing", MotionWatch.diff(null, flat(120)) == 0, "null");
        check("two different sizes change nothing", MotionWatch.diff(new int[10], flat(120)) == 0, "size");
        check("the card cannot repeat faster than the cooldown", MotionWatch.COOLDOWN_MS >= 5000, MotionWatch.COOLDOWN_MS);
        System.out.println((fail > 0 ? "FAIL " : "") + "motion: " + pass + " passed, " + fail + " failed");
        System.exit(fail > 0 ? 1 : 0);
    }
}
