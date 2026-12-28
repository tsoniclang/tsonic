import { URL } from "node:url";
import { stdout } from "node:process";

function expect(input: string, expected: string): void {
    const parsed = new URL(input, null);
    if (parsed.href() !== expected) throw new Error(input + " gave " + parsed.href());
}

export function main(): void {
    expect("https://./", "https://./");
    expect("https://../", "https://../");
    if (URL.canParse("https://1.2.3.09/")) throw new Error("bad octal");
    expect("https://0x/", "https://0.0.0.0/");
    expect("https://0X1./", "https://0.0.0.1/");
    if (URL.canParse("https://a.0x/")) throw new Error("bad IPv4 prefix");
    expect("https://example.org/...", "https://example.org/...");
    expect("https://example.org/.%2E/x", "https://example.org/x");
    expect("https://example.org/%2e%2E", "https://example.org/");
    expect("file:///C|/..", "file:///C:/");
    expect("file:///C:/../x", "file:///C:/x");
    const empty = new URL("a:///", null);
    empty.setPathname("//x/");
    if (empty.href() !== "a:////x/") throw new Error("empty host");
    const absent = new URL("a:/", null);
    absent.setPathname("//x/");
    if (absent.href() !== "a:/.//x/") throw new Error("absent host");
    expect("a:/..//b", "a:/.//b");
    expect("https://alice:pass@more@example.org/", "https://alice:pass%40more@example.org/");
    stdout().write("url boundaries\n");
}
