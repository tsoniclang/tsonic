import { unescape, parse } from "node:querystring";
import { stdout } from "node:process";

function expectUnescape(actual: string, expected: string): void {
    if (actual !== expected) {
        throw new Error("unescape mismatch");
    }
}

export function main(): void {
    const query = parse("name=x+%2b");
    if ((query.get("name") ?? "") !== "x +") throw new Error("plus and encoded plus");
    expectUnescape(unescape("a%41z"), "aAz");
    expectUnescape(unescape("%c2%a3"), "£");
    expectUnescape(unescape("%C2x"), "�x");
    expectUnescape(unescape("%C2%20"), "� ");
    expectUnescape(unescape("%E0%80%80"), "���");
    expectUnescape(unescape("%ED%A0%80"), "���");
    expectUnescape(unescape("%F0%80%80%80"), "����");
    expectUnescape(unescape("%F4%90%80%80"), "����");
    expectUnescape(unescape("x%f0%9f%98%80x"), "x😀x");
    expectUnescape(unescape("%gg"), "%gg");
    expectUnescape(unescape("%"), "%");
    expectUnescape(unescape("%g1"), "%g1");
    expectUnescape(unescape("%A"), "%A");
    expectUnescape(unescape("%%"), "%%");
    expectUnescape(unescape("%E2%82"), "�");
    expectUnescape(unescape("x%FF"), "x�");
    expectUnescape(unescape("abc%EF%BF%BD"), "abc�");
    expectUnescape(unescape("%E2%99%A5"), "♥");
    stdout().write("percent ok\n");
}
