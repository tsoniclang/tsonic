import { URL } from "js:url";

export function main(): void {
    const addr = new URL("http://example.org/a");
    if (addr.protocol() !== "http:" || addr.origin() !== "http://example.org") throw new Error("url");
    if (!URL.canParse("/b", addr.href())) throw new Error("relative");
    if (addr.href() !== "http://example.org/a") throw new Error("url");
}
