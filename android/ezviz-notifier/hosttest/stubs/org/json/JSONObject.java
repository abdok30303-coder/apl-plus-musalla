package org.json;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Test-only stand-in for Android's JSONObject: enough of it to run TvClient on a desktop JVM. */
public class JSONObject {
    private final LinkedHashMap<String, Object> map = new LinkedHashMap<String, Object>();
    private final String raw;

    public JSONObject() { raw = null; }
    public JSONObject(String text) { raw = text; }

    public JSONObject put(String k, Object v) { map.put(k, v); return this; }
    public JSONObject put(String k, boolean v) { map.put(k, v); return this; }

    public String optString(String k, String d) {
        if (raw != null) {
            Matcher m = Pattern.compile("\"" + k + "\"\\s*:\\s*\"([^\"]*)\"").matcher(raw);
            return m.find() ? m.group(1) : d;
        }
        Object v = map.get(k);
        return v == null ? d : String.valueOf(v);
    }

    @Override
    public String toString() {
        StringBuilder s = new StringBuilder("{");
        boolean first = true;
        for (Map.Entry<String, Object> e : map.entrySet()) {
            if (!first) s.append(",");
            first = false;
            s.append(esc(e.getKey())).append(":");
            Object v = e.getValue();
            if (v instanceof Boolean || v instanceof Number) s.append(v);
            else s.append(esc(String.valueOf(v)));
        }
        return s.append("}").toString();
    }

    private static String esc(String v) {
        StringBuilder b = new StringBuilder("\"");
        for (int i = 0; i < v.length(); i++) {
            char c = v.charAt(i);
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c < 0x20) b.append(String.format("\\u%04x", (int) c));
            else b.append(c);
        }
        return b.append('"').toString();
    }
}
