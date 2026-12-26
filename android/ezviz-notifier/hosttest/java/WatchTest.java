import com.instinct.ezcam.Events;
import com.instinct.ezcam.Poll;
import com.instinct.ezcam.Watcher;

/** Off-device checks for the two pieces of the watcher that are pure logic. Run with javac+java. */
public class WatchTest {
    static int pass = 0, fail = 0;

    static void check(String name, boolean ok, Object detail) {
        if (ok) { pass++; System.out.println("PASS  " + name); }
        else { fail++; System.out.println("FAIL  " + name + "  ->  " + detail); }
    }

    public static void main(String[] a) {
        // ---- the event list: camera events in, administrative noise out
        check("motion is an event", Events.camera(10002), 10002);
        check("human detection is an event", Events.camera(10015), 10015);
        check("intrusion is an event", Events.camera(10014), 10014);
        check("doorbell is an event", Events.camera(10016), 10016);
        check("PIR is an event", Events.camera(10000), 10000);
        check("connectivity is not", !Events.camera(40002), 40002);
        check("network down is not", !Events.camera(12084), 12084);
        check("low battery is not", !Events.camera(12031), 12031);
        check("an unknown type is not sent", !Events.camera(99999), 99999);
        check("human detection says so on the card", "Human detected".equals(Events.label(10015)), Events.label(10015));
        check("a plain alarm falls back to motion wording", "Motion detected".equals(Events.label(10002)), Events.label(10002));

        // ---- the polling pace
        Poll p = new Poll();
        long d0 = p.nextDelay();
        check("the first wait is about thirty seconds", d0 >= 28000 && d0 <= 32000, d0);
        p.onEmpty(); p.onEmpty(); p.onEmpty();
        long d1 = p.nextDelay();
        check("after three quiet looks it slows to a minute", d1 >= 58000 && d1 <= 62000, d1);
        p.onEmpty(); p.onEmpty(); p.onEmpty();
        long d2 = p.nextDelay();
        check("then two minutes", d2 >= 118000 && d2 <= 122000, d2);
        p.onEmpty(); p.onEmpty(); p.onEmpty();
        long d3 = p.nextDelay();
        check("then five minutes, and no slower", d3 >= 298000 && d3 <= 302000, d3);
        p.onAlarm();
        long d4 = p.nextDelay();
        check("an alarm puts it back to thirty seconds", d4 >= 28000 && d4 <= 32000, d4);
        check("and the alarm is counted", p.alarms() == 1, p.alarms());

        p.onThrottled("429");
        check("a 429 stops the polling", p.stopped(), "stopped=" + p.stopped());
        long d5 = p.nextDelay();
        check("and the wait is long but never below the floor", d5 >= 15000 && d5 <= 15 * 60 * 1000, d5);
        check("and it says why", "429".equals(p.why()), p.why());

        Poll q = new Poll();
        q.onError();
        long e1 = q.nextDelay();
        check("a plain error moves one step slower", e1 >= 58000 && e1 <= 62000, e1);
        check("and does not stop the polling", !q.stopped(), "stopped=" + q.stopped());

        // the floor holds even if someone asks for something silly
        Poll r = new Poll();
        for (int i = 0; i < 50; i++) r.onEmpty();
        long f = r.nextDelay();
        check("the slowest pace is five minutes, never slower", f >= 298000 && f <= 302000, f);


        // ---- the event topics: the camera's own motion and human reports are events
        check("a motion topic is an event", Watcher.interesting("tns1:RuleEngine/CellMotionDetector/Motion"), "motion");
        check("a human-shape topic is an event", Watcher.interesting("tns1:RuleEngine/MyRuleDetector/HumanShape"), "human");
        check("an intrusion topic is an event", Watcher.interesting("tns1:RuleEngine/FieldDetector/ObjectsInside"), "intrusion");
        check("a doorbell topic is an event", Watcher.interesting("tns1:Device/HardwareTrigger/Doorbell"), "doorbell");
        check("a tamper topic is an event", Watcher.interesting("tns1:Device/Trigger/Tamper"), "tamper");
        check("a housekeeping topic is not an event", !Watcher.interesting("tns1:Device/HardwareFailure/ProcessorFailure"), "processor");
        check("a profile-change topic is not an event", !Watcher.interesting("tns1:Media/ConfigurationChanged"), "media");
        check("an empty topic is not an event", !Watcher.interesting(""), "empty");
        check("a null topic is not an event", !Watcher.interesting(null), "null");
        System.out.println((fail > 0 ? "FAIL " : "") + "watch: " + pass + " passed, " + fail + " failed");
        System.exit(fail > 0 ? 1 : 0);
    }
}
