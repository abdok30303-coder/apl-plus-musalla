package android.content;
import java.util.HashMap;

/** Test-only in-memory SharedPreferences. */
public class SharedPreferences {
    private final HashMap<String, Object> m = new HashMap<String, Object>();

    public String getString(String k, String d) { Object v = m.get(k); return v == null ? d : (String) v; }
    public int getInt(String k, int d) { Object v = m.get(k); return v == null ? d : (Integer) v; }
    public boolean getBoolean(String k, boolean d) { Object v = m.get(k); return v == null ? d : (Boolean) v; }
    public Editor edit() { return new Editor(this); }
    void commit(HashMap<String, Object> pending) { m.putAll(pending); }

    public static class Editor {
        private final SharedPreferences p;
        private final HashMap<String, Object> pending = new HashMap<String, Object>();
        Editor(SharedPreferences p) { this.p = p; }
        public Editor putString(String k, String v) { pending.put(k, v); return this; }
        public Editor putInt(String k, int v) { pending.put(k, v); return this; }
        public Editor putBoolean(String k, boolean v) { pending.put(k, v); return this; }
        public void apply() { p.commit(pending); }
    }
}
