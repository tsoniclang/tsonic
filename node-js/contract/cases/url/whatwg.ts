import { URL, urlToHttpOptions } from "node:url";
import { stdout } from "node:process";

function partsAndSetters(): void {
    const full = new URL("https://user:pass@example.test:8443/a/b?x=1&x=2#frag", null);
    if (full.href() !== "https://user:pass@example.test:8443/a/b?x=1&x=2#frag") throw new Error("href");
    if (full.origin() !== "https://example.test:8443" || full.protocol() !== "https:") throw new Error("origin");
    if (full.username() !== "user" || full.password() !== "pass") throw new Error("auth fields");
    if (full.host() !== "example.test:8443" || full.hostname() !== "example.test" || full.port() !== "8443") throw new Error("authority");
    if (full.pathname() !== "/a/b" || full.search() !== "?x=1&x=2" || full.hash() !== "#frag") throw new Error("parts");
    if (full.toString() !== full.href() || full.toJSON() !== full.href()) throw new Error("aliases");
    stdout().write("full\n");
    const relative = new URL("../next?q=ok", "https://example.test/base/dir/page");
    if (relative.href() !== "https://example.test/base/next?q=ok" || relative.pathname() !== "/base/next" || relative.search() !== "?q=ok") throw new Error("relative");
    stdout().write("relative\n");
    const opaque = new URL("mailto:test@example.test", null);
    if (opaque.origin() !== "null") throw new Error("opaque origin");
    stdout().write("opaque\n");
    const utf8 = new URL("https://example.test/café/𝄞?name=café", null);
    if (utf8.href() !== "https://example.test/caf%C3%A9/%F0%9D%84%9E?name=caf%C3%A9" || utf8.pathname() !== "/caf%C3%A9/%F0%9D%84%9E") throw new Error("utf8 href");
    utf8.setPathname("/naïve");
    if (utf8.pathname() !== "/na%C3%AFve") throw new Error("utf8 setter");
    stdout().write("utf8\n");
    const live = new URL("https://example.test/p?x=1&x=2", null);
    const params = live.searchParams();
    if ((params.get("x") ?? "") !== "1" || params.getAll("x").count !== 2) throw new Error("search init");
    const sharedParams = copy(params);
    const sharedURL = copy(live);
    sharedParams.append("x", "3");
    if (live.search() !== "?x=1&x=2&x=3" || live.href() !== "https://example.test/p?x=1&x=2&x=3") throw new Error("linked append");
    sharedURL.setSearch("?a=1&a=2");
    if ((params.get("a") ?? "") !== "1" || params.getAll("a").count !== 2 || params.has("x")) throw new Error("setSearch live");
    params.set("a", "9");
    if (live.search() !== "?a=9") throw new Error("set via params");
    live.setHref("https://example.test/new?k=v&k=w#h");
    if ((params.get("k") ?? "") !== "v" || params.getAll("k").count !== 2 || live.pathname() !== "/new" || live.hash() !== "#h") throw new Error("setHref live");
    stdout().write("live\n");
    const mutable = new URL("http://example.test/old", null);
    mutable.setProtocol("https:"); mutable.setUsername("alice"); mutable.setPassword("secret");
    if (mutable.href() !== "https://alice:secret@example.test/old") throw new Error("set auth protocol");
    mutable.setPathname("/a b");
    if (mutable.pathname() !== "/a%20b") throw new Error("set pathname encoding");
    mutable.setSearch("?q=a+b"); mutable.setHash("frag");
    if (mutable.search() !== "?q=a+b" || mutable.hash() !== "#frag") throw new Error("set search hash");
    if (mutable.href() !== "https://alice:secret@example.test/a%20b?q=a+b#frag") throw new Error("set full href");
    stdout().write("setters\n");
}

export function main(): void {
    partsAndSetters();
    const authority = new URL("http://example.test/old", null);
    authority.setPort("8080");
    if (authority.port() !== "8080" || authority.host() !== "example.test:8080") throw new Error("port");
    authority.setHost("other.example.test:9000");
    if (authority.hostname() !== "other.example.test" || authority.port() !== "9000") throw new Error("host");
    authority.setHostname("third.example.test");
    if (authority.host() !== "third.example.test:9000") throw new Error("hostname keeps port");
    authority.setPort("80");
    if (authority.port() !== "" || authority.host() !== "third.example.test" || authority.href() !== "http://third.example.test/old") throw new Error("default port");
    authority.setPort("");
    if (authority.port() !== "" || authority.href() !== "http://third.example.test/old") throw new Error("clear port");
    stdout().write("authority\n");
    let invalidAccepted = false;
    try {
        const bad = new URL("relative/path", null);
        const text = bad.href();
        if (text !== "") invalidAccepted = true;
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_URL:")) throw new Error("constructor code");
    }
    if (invalidAccepted) throw new Error("invalid accepted");
    let badBaseAccepted = false;
    try {
        const badBase = new URL("/x", "not a base");
        const text = badBase.href();
        if (text !== "") badBaseAccepted = true;
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_URL:")) throw new Error("base code");
    }
    if (badBaseAccepted) throw new Error("bad base accepted");
    stdout().write("invalid constructor\n");
    const kept = new URL("https://example.test/keep?x=1#h", null);
    const before = kept.href();
    let rejected = false;
    try {
        kept.setHref("not a url");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_URL:")) throw new Error("setter code");
        rejected = true;
    }
    if (!rejected) throw new Error("invalid setter accepted");
    if (kept.href() !== before || kept.search() !== "?x=1" || kept.hash() !== "#h") throw new Error("changed after failure");
    stdout().write("invalid setter\n");
    const httpUrl = new URL("http://user:pass@example.test:8080/path?x=1#frag", null);
    const options = urlToHttpOptions(httpUrl);
    if (options.protocol !== "http:" || options.hostname !== "example.test" || options.port !== "8080") throw new Error("http fields");
    if (options.path !== "/path?x=1" || (options.auth ?? "") !== "user:pass") throw new Error("http path auth");
    stdout().write(options.protocol + "//" + options.hostname + ":" + options.port + options.path + "\n");
    const decoded = urlToHttpOptions(new URL("http://a%40b:p%40ss@example.test/", null));
    if ((decoded.auth ?? "") !== "a@b:p@ss" || decoded.port !== "" || decoded.path !== "/") throw new Error("auth decode");
    const bare = urlToHttpOptions(new URL("https://example.test/", null));
    if (bare.auth !== null || bare.port !== "" || bare.protocol !== "https:" || bare.path !== "/") throw new Error("no auth");
    stdout().write("auth a@b:p@ss\nbare\n");
}
