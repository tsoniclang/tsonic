import { translate } from "./patterns/translate";
import { Unicode } from "./patterns/unicode";
import { Hit, Scan, search, replace, divide } from "./patterns/search";

function expect(data: Unicode, source: string, flags: string, text: string, answer: boolean): void {
    const pattern = translate(source, flags);
    if ((search(data, pattern, text, text.start) !== null) !== answer) throw new Error(source + " on " + text);
}

function capture(data: Unicode, source: string, text: string, index: uint32, answer: string | null): void {
    const pattern = translate(source, "");
    const hit = search(data, pattern, text, text.start);
    if (hit === null) throw new Error(source);
    const result = hit.group(index);
    if (answer === null ? result !== null : result === null || result !== answer) throw new Error(source + " on " + text);
}

function ordered(data: Unicode): void {
    capture(data, "(?<=(\\d+)(\\d+))$", "1234", 1, "1");
    capture(data, "(?<=(\\d+)(\\d+))$", "1234", 2, "234");
    capture(data, "^(?:|a)*$", "a", 0, "a");
    capture(data, "^(a?){2}b$", "ab", 1, "");
    capture(data, "(a(b)?)+", "aba", 2, null);
    capture(data, "a+?b", "aaaab", 0, "aaaab");
    capture(data, "a+?", "aaaab", 0, "a");
    capture(data, "(?=(a+))a*b\\1", "baabac", 1, "a");
    capture(data, "(?!a(b))a.", "ac", 1, null);
    capture(data, "(?:(a)c|a(b))", "ab", 1, null);
    capture(data, "(?<=(a))b", "ab", 1, "a");
    expect(data, "(?<=(a)\\1)b", "", "ab", true);
    expect(data, "(?<=\\1(a))b", "", "ab", false);
    expect(data, "(?<=\\1(a))b", "", "aab", true);
    expect(data, "\\k<name>(?<name>a)", "", "a", true);
    expect(data, "(a)?b\\1", "", "b", true);
    expect(data, "a{1000000000000000000000}", "", "aaa", false);
    expect(data, "a{0,1000000000000000000000}b", "", "aaaab", true);
}

function classes(data: Unicode): void {
    expect(data, "^[äσ]+$", "i", "ÄςΣ", true);
    expect(data, "^\\p{scx=Greek}+$", "", "αβ", true);
    expect(data, "^\\P{Lowercase_Letter}$", "i", "a", true);
    expect(data, "^[^\\p{Ll}]$", "i", "A", false);
    expect(data, "^[a-z]+$", "i", "Kſ", true);
    expect(data, "^\\b\\w\\b$", "i", "K", true);
    expect(data, "^\\W$", "i", "K", false);
    expect(data, "^\\s$", "", "\uFEFF", true);
    expect(data, "^\\s$", "", "\u0085", false);
    expect(data, "^.$", "", "😀", true);
    expect(data, "^.$", "s", "\n", true);
    expect(data, "^.$", "", "\n", false);
    expect(data, "^x$", "m", "a\u2028x\u2029b", true);
    expect(data, "\\uD83D", "", "😀", false);
    expect(data, "\\uD83D\\uDE00", "", "😀", true);
    expect(data, "^(.)\\1$", "i", "Σς", true);
}

function scans(data: Unicode): void {
    const empty = translate("", "");
    const text = "A😀B";
    let scan = new Scan(text);
    let again = new Scan(text);
    let at = text.start;
    for (let n: uint32 = 0; n < 4; n += 1) {
        const hit = scan.next(data, empty);
        if (hit === null || hit.start !== at || hit.end !== at) throw new Error("empty scan");
        at = at.next() ?? text.end;
    }
    if (scan.next(data, empty) !== null || scan.next(data, empty) !== null) throw new Error("late scan");
    const first = again.next(data, empty);
    if (first === null || first.start !== text.start) throw new Error("independent");
    const before = translate("(?<=(?<left>A)).", "");
    const hit = search(data, before, text, text.start.next() ?? text.end);
    if (hit === null || (hit.group("left") ?? "") !== "A" || (hit.group(0) ?? "") !== "😀") throw new Error("context");
    let failed = false;
    try { hit.group("unknown"); } catch (e) { failed = e.message === "The pattern has no such group"; }
    if (!failed) throw new Error("unknown");
}

function wrap(hit: Hit): string { return "<" + (hit.group(0) ?? "") + ">"; }

function pieces(data: Unicode): void {
    const empty = translate("(?:)", "");
    const a = translate("(a)", "");
    if (replace(data, a, "aba", "$1", false) !== "$1ba") throw new Error("literal");
    if (replace(data, a, "aba", wrap, true) !== "<a>b<a>") throw new Error("callback");
    if (replace(data, empty, "😀", "-", true) !== "-😀-") throw new Error("empty");
    if (divide(data, a, "aba").join(":") !== ":b:") throw new Error("split");
    if (divide(data, empty, "😀b").join(":") !== "😀:b") throw new Error("empty split");
    if (divide(data, empty, "").count !== 0 || divide(data, a, "").count !== 1) throw new Error("empty input");
}

export function main(): void {
    const data = new Unicode();
    ordered(data);
    classes(data);
    scans(data);
    pieces(data);
}
