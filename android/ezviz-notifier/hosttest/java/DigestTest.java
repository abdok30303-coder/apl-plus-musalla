import com.instinct.ezcam.Digest;

/** The worked example in RFC 2617, section 3.5: if this matches, the arithmetic is right. */
public class DigestTest {
    static int pass = 0, fail = 0;
    static void check(String name, boolean ok, Object d) {
        if (ok) { pass++; System.out.println("PASS  " + name); }
        else { fail++; System.out.println("FAIL  " + name + "  ->  " + d); }
    }
    public static void main(String[] a) {
        Digest d = Digest.parse("Digest realm=\"testrealm@host.com\", qop=\"auth,auth-int\", "
                + "nonce=\"dcd98b7102dd2f0e8b11d0f600bfb0c093\", opaque=\"5ccc069c403ebaf9f0171e9517f40e41\"");
        check("a digest challenge is read", d != null && "testrealm@host.com".equals(d.realm), d == null ? "null" : d.realm);
        check("the nonce is read", "dcd98b7102dd2f0e8b11d0f600bfb0c093".equals(d.nonce), d == null ? "null" : d.nonce);
        check("the opaque is read", "5ccc069c403ebaf9f0171e9517f40e41".equals(d.opaque), d == null ? "null" : d.opaque);
        String h = d.header("Mufasa", "Circle Of Life", "GET", "/dir/index.html", 1, "0a4f113b");
        check("the RFC 2617 example response is reproduced",
                h.contains("response=\"6629fae49393a05397450978507c4ef1\""), h);
        check("and the header names the user and the uri", h.contains("username=\"Mufasa\"") && h.contains("uri=\"/dir/index.html\""), h);
        check("a basic challenge is not a digest", Digest.parse("Basic realm=\"x\"") == null, "basic");
        check("a null header is not a challenge", Digest.parse(null) == null, "null");
        System.out.println((fail > 0 ? "FAIL " : "") + "digest: " + pass + " passed, " + fail + " failed");
        System.exit(fail > 0 ? 1 : 0);
    }
}
