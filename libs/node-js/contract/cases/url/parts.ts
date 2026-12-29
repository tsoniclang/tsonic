import { HttpUrlOptions, format, parse, urlToHttpOptions } from "node:url";
import { URLSearchParamsEntry, URL } from "js:url";
import { stdout } from "node:process";

function checkHttpOptions(): void {
    const parsed = URL.parse("https://[2001:db8::1]:444/a?b=2#frag");
    if (parsed === null) throw new Error("URL.parse returned null");
    const options: HttpUrlOptions = urlToHttpOptions(parsed);
    if (options.protocol !== "https:") throw new Error("options protocol");
    if (options.hostname !== "2001:db8::1") throw new Error("options hostname");
    if (options.port !== "444") throw new Error("options port");
    if (options.path !== "/a?b=2") throw new Error("options path");
    if (options.auth !== null) throw new Error("options auth");

    const rejected = URL.parse("abc", "??");
    if (rejected !== null) throw new Error("invalid URL accepted");

    const legacy = parse("#n", false);
    if (legacy.pathname !== null) throw new Error("legacy pathname");
    if (legacy.path !== null) throw new Error("legacy path");
    if (legacy.query !== null) throw new Error("legacy query");
    if ((legacy.href ?? "") !== "#n") throw new Error("legacy href");
    const formatted = format(legacy);
    if (formatted !== "#n") throw new Error("legacy format");
}

export function main(): void {
    checkHttpOptions();
    const options = new HttpUrlOptions("https:", "api.example.test", "8443", "/v1/items", "user:pass");
    if (options.protocol !== "https:") throw new Error("options protocol");
    if (options.hostname !== "api.example.test") throw new Error("options hostname");
    if (options.port !== "8443") throw new Error("options port");
    if (options.path !== "/v1/items") throw new Error("options path");
    if ((options.auth ?? "") !== "user:pass") throw new Error("options auth");
    const noAuth = new HttpUrlOptions("http:", "plain.example.test", "80", "/health", null);
    if (noAuth.auth !== null || noAuth.protocol !== "http:" || noAuth.path !== "/health") throw new Error("options null auth");
    const entry = new URLSearchParamsEntry("tag", "blue");
    if (entry.name !== "tag") throw new Error("entry name");
    if (entry.value !== "blue") throw new Error("entry value");
    const other = new URLSearchParamsEntry("mode", "fast");
    if (other.name !== "mode" || other.value !== "fast") throw new Error("other entry");
    stdout().write("url parts ok\n");
}
