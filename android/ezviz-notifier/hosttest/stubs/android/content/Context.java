package android.content;
import java.util.HashMap;

/** Test-only Context: one store per name, kept for the life of the JVM. */
public class Context {
    public static final int MODE_PRIVATE = 0;
    private static final HashMap<String, SharedPreferences> ALL = new HashMap<String, SharedPreferences>();

    public SharedPreferences getSharedPreferences(String name, int mode) {
        SharedPreferences p = ALL.get(name);
        if (p == null) { p = new SharedPreferences(); ALL.put(name, p); }
        return p;
    }
}
