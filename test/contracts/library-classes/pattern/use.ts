import { RegExp, literal, type Match } from "common:pattern";
import { at16, offset16, replace, replaceAll, split, join } from "common:text";
import { message } from "common:failure";

function verdicts(): void {
    const result = literal("😀(", "g");
    const syntax = result.error;
    if (syntax === null || syntax.flags || syntax.offset !== 2 || syntax.reason !== "This group has no end") {
        throw new Error("Pattern must be read first");
    }
    const flag = literal("a", "ii").error;
    if (flag === null || !flag.flags || flag.offset !== 1) throw new Error("Repeated flag");
    try { const bad = new RegExp("😀(", "g"); }
    catch (e) {
        if (e.message() === syntax.reason) return;
        throw move(e);
    }
    throw new Error("Invalid dynamic pattern");
}

function captures(): void {
    const input = "😀a";
    const p = input.at16(2);
    if (p === null) throw new Error("Bad offset");
    const hit = /(?<=(?<prefix>😀))a(b)?/.find(input, p);
    if (hit === null || hit.group("prefix") !== "😀" || hit.group(2) !== null || hit.groupEnd(2) !== null ||
        hit.group(0) !== hit.text()) throw new Error("Capture state");
    const before = hit.groupStart("prefix");
    if (before === null || input.offset16(before) !== 0) throw new Error("Earlier context");
}

export function main(): void {
    verdicts();
    captures();
    const empty = new RegExp("");
    if ("😀".replaceAll(empty, "-") !== "-😀-" || "a".replace(/a/, "$&") !== "$&") throw new Error("Replacement");
    if ("".split(empty).len() !== 0 || join("aba".split(/(b)/), ".") !== "a.a") throw new Error("Pieces");
    const repeated = /a/i;
    const out = "aA".replaceAll(repeated, (m: Match): string => {
        if (!repeated.test("A")) throw new Error("Nested search");
        return m.text() + m.text();
    });
    if (out !== "aaAA") throw new Error("Saved match");
}
