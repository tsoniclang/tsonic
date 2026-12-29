import { checkPatterns, type PatternCase } from "./pattern-reader.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

function engine(text: string): boolean {
    try {
        new RegExp(text, "u");
        return true;
    } catch {
        return false;
    }
}

test("the reader accepts the grammar of the edition with the flag u", () => {
    const right = [
        "",
        "|",
        "a||b",
        "(?:)",
        "()",
        ".",
        "^$",
        "a*?b+?c??",
        "a{2}b{2,}?c{2,5}",
        "a{0}",
        "a{00002,10}",
        "a{99999999999999999999}",
        "a{18446744073709551616,18446744073709551617}",
        "(?=a)b",
        "(?!a)",
        "(?<=a)",
        "(?<!a)",
        "(?<year>\\d{4})-\\k<year>",
        "\\k<later>(?<later>x)",
        "\\1(a)",
        "(a)\\1{2}",
        "(?<$>a)(?<_\\u0061>b)(?<\\u{1d4d0}>c)(?<\\ud835\\udcd1>d)(?<π>e)",
        "\\d\\D\\s\\S\\w\\W\\b\\B",
        "\\f\\n\\r\\t\\v\\0\\cA\\cz\\x41\\u0041\\u{41}\\u{000000010ffff}",
        "\\ud83d\\ude00+",
        "\\ud83d",
        "\\ud83d\\u0041",
        "\\^\\$\\\\\\.\\*\\+\\?\\(\\)\\[\\]\\{\\}\\|\\/",
        "/",
        "\n",
        "-",
        "😀{2}",
        "[]",
        "[^]",
        "[a-z]",
        "[-a]",
        "[a-]",
        "[a-c-e]",
        "[\\b]",
        "[\\-]",
        "[\\d-]",
        "[-\\d]",
        "[(){}|.*+?^$/]",
        "[\\0-\\x1f]",
        "[😀-😂]",
        "[\\ud83d\\ude00-\\u{1f602}]",
        "[\\ud800-\\udfff]",
        "[a-a]",
        "[\\p{L}\\P{Script=Greek}]",
        "\\p{Lu}\\p{Alphabetic}\\p{sc=Grek}\\p{Script_Extensions=Latin}\\p{gc=Nd}\\p{General_Category=punct}",
    ];
    checkPatterns(right.map(text => [text, true]));
    for (const text of right) {
        assert.equal(engine(text), true, text);
    }
});

test("the package reader checks the Unicode literal syntax cases from Test262", () => {
    const file = new URL("./test262-patterns.json", import.meta.url);
    const corpus: { accepted: string[]; refused: string[] } = JSON.parse(readFileSync(file, "utf8"));
    assert.equal(corpus.accepted.length, 3400);
    assert.equal(corpus.refused.length, 212);
    checkPatterns(corpus.accepted.map(pattern => [pattern, true]));
    checkPatterns(corpus.refused.map(pattern => [pattern, false]));
});

test("a surrogate escape is legal but cannot match half of a scalar", () => {
    const patterns = ["\\ud83d", "\\ude00", "\\u{d800}", "[\\ud800-\\udfff]"];
    checkPatterns(patterns.map(pattern => [pattern, true]));
    for (const pattern of patterns) {
        assert.equal(new RegExp(pattern, "u").test("😀"), false, pattern);
    }
    assert.equal(/\ud83d\ude00/u.test("😀"), true);
});

test("a mistake has its place and its reason", () => {
    const table: [string, string, string][] = [
        ["a\\", "\\", "Nothing follows the backslash"],
        ["[\\", "\\", "Nothing follows the backslash"],
        ["ab(c", "(", "This group has no end"],
        ["(a(?:b)", "(", "This group has no end"],
        ["x[ab", "[", "This set has no end"],
        ["a)", ")", "A closing bracket that opens nothing needs a backslash"],
        ["a]", "]", "A closing bracket that opens nothing needs a backslash"],
        ["*", "*", "There is nothing in front of this that can be repeated"],
        ["a**", "*", "There is nothing in front of this that can be repeated"],
        ["(?=a)*", "*", "There is nothing in front of this that can be repeated"],
        ["(?<!a)+", "+", "There is nothing in front of this that can be repeated"],
        ["\\b+", "+", "There is nothing in front of this that can be repeated"],
        ["{1}", "{", "There is nothing in front of this that can be repeated"],
        ["a{1", "{1", "A repetition is written {2}, {2,} or {2,5}"],
        ["a{,5}", "{", "A repetition is written {2}, {2,} or {2,5}"],
        ["a{3,2}", "{3,2}", "The smaller number comes first"],
        ["a{10,9}", "{10,9}", "The smaller number comes first"],
        ["\\2(a)", "\\2", "The pattern has no such group"],
        ["(a)\\10", "\\10", "The pattern has no such group"],
        ["\\k<a>", "\\k<a>", "The pattern has no such group"],
        ["\\k", "\\k", "A group is named by \\k<name>"],
        ["(?<1a>b)", "1", "This is no name of a group"],
        ["(?<>b)", ">", "This is no name of a group"],
        ["(?<a b>c)", "a ", "This is no name of a group"],
        ["(?i:a)", "(?i", "A group begins with (, (?:, (?=, (?!, (?<=, (?<! or (?<name>"],
        ["(?<a>b)|(?<a>c)", "a>", "Another group has this name"],
        ["(?<a>b)(?<\\u0061>c)", "\\u0061>", "Another group has this name"],
        ["\\-", "\\-", "Patterns have no such escape"],
        ["\\q", "\\q", "Patterns have no such escape"],
        ["\\c1", "\\c", "Patterns have no such escape"],
        ["\\01", "\\0", "Patterns have no such escape"],
        ["[\\1]", "\\1", "Patterns have no such escape"],
        ["[\\B]", "\\B", "Patterns have no such escape"],
        ["\\x4", "\\x4", "This escape needs more hexadecimal digits"],
        ["\\u12", "\\u12", "This escape needs more hexadecimal digits"],
        ["\\u{110000}", "\\u{110000", "\\u{…} needs a number up to 10FFFF"],
        ["\\u{}", "\\u{", "\\u{…} needs a number up to 10FFFF"],
        ["[b-a]", "b-a", "The smaller character of a range comes first"],
        ["[\\d-z]", "\\d-z", "A range goes from one character to another one"],
        ["[a-\\w]", "a-\\w", "A range goes from one character to another one"],
        ["\\p{Nothing}", "\\p{Nothing}", "ECMAScript 2024 has no such property of characters"],
        ["\\p", "\\p", "ECMAScript 2024 has no such property of characters"],
        ["\\p{sc=Nothing}", "\\p{sc=Nothing}", "ECMAScript 2024 has no such property of characters"],
        ["\\p{Greek}", "\\p{Greek}", "ECMAScript 2024 has no such property of characters"],
        ["\\p{lu}", "\\p{lu}", "ECMAScript 2024 has no such property of characters"],
        ["\\p{RGI_Emoji}", "\\p{RGI_Emoji}", "ECMAScript 2024 has no such property of characters"],
        ["\\p{gc=}", "\\p{gc=}", "ECMAScript 2024 has no such property of characters"],
        ["\\p{sc=Garay}", "\\p{sc=Garay}", "ECMAScript 2024 has no such property of characters"],
    ];
    // These three are newer than the edition, and the engine knows them.
    const newer = new Set(["(?i:a)", "(?<a>b)|(?<a>c)", "\\p{sc=Garay}"]);
    checkPatterns(table.map(([text, place, reason]) => [text, false, place, reason]));
    for (const [text] of table) {
        if (!newer.has(text)) {
            assert.equal(engine(text), false, text);
        }
    }
});

test("the limits for groups are the same everywhere", () => {
    const nested = (count: number) => "(".repeat(count) + ")".repeat(count);
    checkPatterns([
        [nested(256), true],
        [nested(257), false, "(", "Groups are nested more than 256 deep"],
    ]);
    // Each large spelling has its own evaluation budget, as it does in a separate project.
    checkPatterns([["()".repeat(32767), true]]);
    checkPatterns([["()".repeat(32768), false, "(", "The pattern has more than 32767 groups"]]);
    checkPatterns([["(?:)".repeat(40000), true]]);
});

test("the reader and the engine agree about patterns from random parts", () => {
    const parts = [
        "a",
        "b",
        "-",
        "^",
        "$",
        ".",
        "*",
        "+",
        "?",
        "{",
        "}",
        "{2}",
        "{2,1}",
        "{1,}",
        ",",
        "(",
        ")",
        "(?:",
        "(?=",
        "(?!",
        "(?<=",
        "(?<!",
        "(?<n>",
        "(?<m>",
        "[",
        "]",
        "[^",
        "|",
        "\\",
        "\\d",
        "\\b",
        "\\B",
        "\\1",
        "\\2",
        "\\k<n>",
        "\\k<",
        "<",
        ">",
        "\\u",
        "\\ud83d",
        "\\ude00",
        "\\u{61}",
        "\\x4",
        "1",
        "0",
        "\\0",
        "\\c",
        "\\p{L}",
        "\\P{sc=",
        "Greek}",
        "\\-",
        "\\/",
        "/",
        "😀",
        "é",
        "=",
        "!",
        ":",
    ];
    let state = 20240622;
    const next = (count: number) => {
        state = (Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0;
        return ((state ^ (state >>> 13)) >>> 0) % count;
    };
    const cases: PatternCase[] = [];
    let accepted = 0;
    for (let round = 0; round < 60000; round += 1) {
        let text = "";
        for (let count = 1 + next(7); count !== 0; count -= 1) {
            text += parts[next(parts.length)]!;
        }
        const valid = engine(text);
        cases.push([text, valid, null, null, true]);
        if (valid) {
            accepted += 1;
        }
    }
    checkPatterns(cases);
    assert.ok(accepted > 5000, "accepted " + accepted);
});
