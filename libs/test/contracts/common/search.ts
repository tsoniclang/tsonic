import { next, end, join, replace, replaceAll, split, start } from "common:text";
import { RegExp, type Match } from "common:pattern";

function expect(source: string, flags: string, text: string, answer: boolean): void {
    const pattern = new RegExp(source, flags);
    if ((pattern.find(text) !== null) !== answer) {
        throw new Error(source + " on " + text);
    }
}

function capture(source: string, text: string, index: uint32, answer: string | null): void {
    const pattern = new RegExp(source, "");
    const hit = pattern.find(text);
    if (hit === null) {
        throw new Error(source);
    }
    const result = hit.group(index);
    if (answer === null ? result !== null : result === null || result !== answer) {
        throw new Error(source + " on " + text);
    }
}

function ordered(): void {
    capture("(?<=(\\d+)(\\d+))$", "1234", 1, "1");
    capture("(?<=(\\d+)(\\d+))$", "1234", 2, "234");
    capture("^(?:|a)*$", "a", 0, "a");
    capture("^(a?){2}b$", "ab", 1, "");
    capture("(a(b)?)+", "aba", 2, null);
    capture("a+?b", "aaaab", 0, "aaaab");
    capture("a+?", "aaaab", 0, "a");
    capture("(?=(a+))a*b\\1", "baabac", 1, "a");
    capture("(?!a(b))a.", "ac", 1, null);
    capture("(?:(a)c|a(b))", "ab", 1, null);
    capture("(?<=(a))b", "ab", 1, "a");
    expect("(?<=(a)\\1)b", "", "ab", true);
    expect("(?<=\\1(a))b", "", "ab", false);
    expect("(?<=\\1(a))b", "", "aab", true);
    expect("\\k<name>(?<name>a)", "", "a", true);
    expect("(a)?b\\1", "", "b", true);
    expect("a{1000000000000000000000}", "", "aaa", false);
    expect("a{0,1000000000000000000000}b", "", "aaaab", true);
}

function classes(): void {
    expect("^[äσ]+$", "i", "ÄςΣ", true);
    expect("^\\p{scx=Greek}+$", "", "αβ", true);
    expect("^\\P{Lowercase_Letter}$", "i", "a", true);
    expect("^[^\\p{Ll}]$", "i", "A", false);
    expect("^[a-z]+$", "i", "Kſ", true);
    expect("^\\b\\w\\b$", "i", "K", true);
    expect("^\\W$", "i", "K", false);
    expect("^\\s$", "", "\uFEFF", true);
    expect("^\\s$", "", "\u0085", false);
    expect("^.$", "", "😀", true);
    expect("^.$", "s", "\n", true);
    expect("^.$", "", "\n", false);
    expect("^x$", "m", "a\u2028x\u2029b", true);
    expect("\\uD83D", "", "😀", false);
    expect("\\uD83D\\uDE00", "", "😀", true);
    expect("^(.)\\1$", "i", "Σς", true);
}

function scans(): void {
    const empty = new RegExp("", "");
    const text = "A😀B";
    const matches = empty.findAll(text);
    for (let i: uint32 = 0; i < 2; i += 1) {
        let at = text.start();
        let count: uint32 = 0;
        for (const hit of matches) {
            if (hit.start().compare(at) !== 0 || hit.end().compare(at) !== 0 || count >= 4) {
                throw new Error("empty scan");
            }
            at = text.next(at) ?? text.end();
            count += 1;
        }
        if (count !== 4) {
            throw new Error("independent scan");
        }
    }
    const before = new RegExp("(?<=(?<left>A)).", "");
    const hit = before.find(text, text.next(text.start()) ?? text.end());
    if (hit === null || (hit.group("left") ?? "") !== "A" || (hit.group(0) ?? "") !== "😀") {
        throw new Error("context");
    }
    let failed = false;
    try {
        hit.group("unknown");
    } catch (e) {
        failed = e.message === "The pattern has no such group";
    }
    if (!failed) {
        throw new Error("unknown");
    }
}

function wrap(hit: Match): string {
    return "<" + (hit.group(0) ?? "") + ">";
}

function pieces(): void {
    const empty = new RegExp("(?:)", "");
    const a = new RegExp("(a)", "");
    if ("aba".replace(a, "$1") !== "$1ba") {
        throw new Error("literal");
    }
    if ("aba".replaceAll(a, wrap) !== "<a>b<a>") {
        throw new Error("callback");
    }
    if ("😀".replaceAll(empty, "-") !== "-😀-") {
        throw new Error("empty");
    }
    if ("aba".split(a).join(":") !== ":b:") {
        throw new Error("split");
    }
    if ("😀b".split(empty).join(":") !== "😀:b") {
        throw new Error("empty split");
    }
    if ("".split(empty).len() !== 0 || "".split(a).len() !== 1) {
        throw new Error("empty input");
    }
}

export function main(): void {
    ordered();
    classes();
    scans();
    pieces();
}
