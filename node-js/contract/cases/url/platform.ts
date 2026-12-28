import { URL, URLSearchParams } from "js:url";
import { LegacyUrl, parse, format, domainToASCII, domainToUnicode, fileURLToPath, pathToFileURL } from "node:url";
import { stdout } from "node:process";

export function main(): void {
    const params = new URLSearchParams();
    params.append("x", "1");
    params.append("x", "4");
    params.delete("x", "1");
    if (params.has("x", "1") || !params.has("x", "4")) throw new Error("delete by value");
    const made = new LegacyUrl("https:", true, null, null, null, "example.test", null, "", params, null, null, null);
    if (format(made) !== "https://example.test?x=4") throw new Error("empty search");
    const path = parse("x");
    if ((path.pathname ?? "") !== "x") throw new Error("legacy");
    if (URL.canParse("x") || URL.parse("x") !== null) throw new Error("relative");
    const base = "https://example.test/";
    if (!URL.canParse("x", base)) throw new Error("valid base");
    const url = URL.parse("x", base);
    if (url === null || url.href() !== base + "x") throw new Error("URL.parse");
    const absolute = new URL(base);
    absolute.setPort("invalid");
    if (absolute.href() !== base) throw new Error("port changed");
    const file = pathToFileURL("sample");
    if (fileURLToPath(file) !== fileURLToPath(file.href())) throw new Error("file path");
    if (domainToASCII("café.test") !== "xn--caf-dma.test" || domainToUnicode("xn--caf-dma.test") !== "café.test") {
        throw new Error("IDNA");
    }
    if (domainToASCII("xn--a.com") !== "xn--a.com" || domainToUnicode("xn--a.com") !== "xn--a.com") throw new Error("invalid ACE label");
    if (domainToASCII("xn--a.ß.de") !== "" || domainToUnicode("xn--a.ß.de") !== "") throw new Error("mixed host");
    if (domainToASCII("faß.de") !== "xn--fa-hia.de" || domainToUnicode("xn--fa-hia.de") !== "faß.de") throw new Error("sharp s");
    if (domainToASCII("💡.com") !== "xn--ds8h.com" || domainToUnicode("xn--ds8h.com") !== "💡.com") throw new Error("emoji");
    if (domainToASCII("127.1") !== "127.0.0.1" || domainToASCII("Example.COM/path") !== "example.com") throw new Error("host end");
    const hostless = new URL("non-spec:/.//p?#");
    const alias = hostless.clone();
    const live = alias.searchParams();
    alias.setHref("data:text/plain,abc?a=1#f");
    if (hostless.href() !== "data:text/plain,abc?a=1#f" || !live.has("a")) throw new Error("opaque alias");
    hostless.setHref("non-spec:/.//p?#");
    if (alias.href() !== "non-spec:/.//p?#" || live.has("a")) throw new Error("hostless alias");
    live.append("x", "a b");
    if (hostless.href() !== "non-spec:/.//p?x=a+b#") throw new Error("encoded query");
    stdout().write("ok\n");
}
