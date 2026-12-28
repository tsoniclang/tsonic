import { format, parse, resolve, LegacyUrl } from "node:url";
import { URLSearchParams } from "js:url";
import { stdout } from "node:process";

export function main(): void {
    const original = "https://user:pass@example.test:8080/a/b?x=1&x=2&q=hello+world#frag";
    const parsed = parse(original, true);
    if ((parsed.protocol ?? "") !== "https:" || (parsed.slashes ?? false) !== true) throw new Error("scheme");
    if ((parsed.auth ?? "") !== "user:pass" || (parsed.host ?? "") !== "example.test:8080" || (parsed.port ?? "") !== "8080" || (parsed.hostname ?? "") !== "example.test") throw new Error("authority");
    if ((parsed.hash ?? "") !== "#frag" || (parsed.search ?? "") !== "?x=1&x=2&q=hello+world") throw new Error("search hash");
    if ((parsed.pathname ?? "") !== "/a/b" || (parsed.path ?? "") !== "/a/b?x=1&x=2&q=hello+world") throw new Error("path");
    if ((parsed.href ?? "") !== original) throw new Error("href");
    const query = parsed.query.clone();
    if (query === null) throw new Error("query missing");
    if (query.size() !== 3 || (query.get("x") ?? "") !== "1" || query.getAll("x").len() !== 2) throw new Error("duplicate query");
    if ((query.get("q") ?? "") !== "hello world") throw new Error("query space");
    query.append("name", "café");
    if (query.toString() !== "x=1&x=2&q=hello+world&name=caf%C3%A9") throw new Error("query utf8");
    if ((parsed.search ?? "") !== "?x=1&x=2&q=hello+world") throw new Error("search raw");
    if (format(parsed) !== original) throw new Error("format search precedence");
    stdout().write("parse query\n");
    stdout().write("format parsed\n");

    const plain = parse("http://example.test/p?a=1&a=2", false);
    if (plain.query !== null) throw new Error("query should be null");
    if ((plain.protocol ?? "") !== "http:" || (plain.slashes ?? false) !== true || (plain.hostname ?? "") !== "example.test") throw new Error("plain authority");
    if ((plain.search ?? "") !== "?a=1&a=2" || (plain.path ?? "") !== "/p?a=1&a=2") throw new Error("plain path");
    if (plain.port !== null || plain.auth !== null || plain.hash !== null) throw new Error("plain absent");
    stdout().write("parse plain\n");

    const params = new URLSearchParams(null);
    params.append("a", "1");
    params.append("a", "2");
    const made = new LegacyUrl(
        "https:",
        true,
        null,
        "example.test",
        null,
        "example.test",
        "#top",
        null,
        params,
        "/x",
        "/x",
        null
    );
    if (format(made) !== "https://example.test/x?a=1&a=2#top") throw new Error("format query");
    stdout().write("format query\n");

    if (resolve("https://example.test/a/b", "../c?x=1") !== "https://example.test/c?x=1") throw new Error("resolve relative");
    if (resolve("https://example.test/a/b", "//example.test/x") !== "https://example.test/x") throw new Error("resolve host");
    if (resolve("https://example.test/a/b", "/root#h") !== "https://example.test/root#h") throw new Error("resolve root");
    stdout().write("resolve\n");

    const loose = parse("relative/path", false);
    if (loose.protocol !== null || loose.host !== null || loose.search !== null || loose.query !== null) throw new Error("loose absent");
    if ((loose.pathname ?? "") !== "relative/path" || (loose.path ?? "") !== "relative/path" || (loose.href ?? "") !== "relative/path") throw new Error("loose path");
    stdout().write("nonthrowing parse\n");
}
