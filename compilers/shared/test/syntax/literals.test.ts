import { Catalog, Scanner, SourceCursor, type TokenKind, tokenName, unitRejection } from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { reportsFor, unitOf } from "../fixtures/unit.ts";

function scan(text: string, diagnostics = 1) {
    const unit = unitOf(text);
    const reports = reportsFor(unit, 0xffffffff, diagnostics);
    const cursor = new SourceCursor(unit.text());
    const scanner = new Scanner(unit.key(), unit.text(), cursor);
    assert.equal(scanner.scan(reports), diagnostics > 0);
    return { unit, scanner, reports, cursor };
}

function literal(text: string, kind: TokenKind) {
    const { scanner, reports } = scan(text);
    assert.equal(reports.errorCount(), 0, text);
    assert.deepEqual([tokenName(scanner.kind()), scanner.start(), scanner.end()], [kind, 0, text.length], text);
    const value = kind === "String" ? scanner.stringValue() : null;
    assert.equal(scanner.scan(reports), true);
    assert.equal(tokenName(scanner.kind()), "End");
    assert.throws(() => scanner.stringValue(), /Expected string/);
    return value;
}

function malformed(text: string, code: string, start = 0, end = text.length) {
    const { unit, scanner, reports, cursor } = scan(text);
    assert.equal(tokenName(scanner.kind()), "Error", text);
    assert.deepEqual([scanner.start(), scanner.end()], [0, text.length], text);
    assert.equal(reports.errorCount(), 1);
    const issue = unitRejection(reports, unit, cursor).diagnostics[0];
    assert.deepEqual([issue?.code, issue?.site.start, issue?.site.end], [code, start, end], text);
    const denied = scan(text, 0);
    assert.equal(denied.reports.stopped(), true);
    assert.equal(denied.reports.errorCount(), 0);
    assert.equal(denied.scanner.scan(denied.reports), false);
    assert.equal(denied.reports.limit(new Catalog()).charge.operation(), code);
    assert.equal(denied.scanner.position(), text.length);
}

test("radix and decimal token boundaries do not round or evaluate the number", () => {
    for (const value of ["0", "0b1_101", "0B11", "0o7_0", "0O3", "0xCA_FE", "0Xf", "9_007_199_254_740_993"]) {
        literal(value, "Integer");
    }
    for (const value of ["1.", "1.e2", ".125", "1e-8", "1_2.3_4E+5_6", "0.0", "1e" + "9".repeat(32000)]) {
        literal(value, "Float");
    }
    for (const invalid of [
        "00",
        "09",
        "0_1",
        "01.2",
        "1__2",
        "1_",
        "1_.2",
        "1._2",
        "1e_2",
        "1e+",
        "1e-0_",
        "1e2e3",
        "0x",
        "0x_1",
        "0b102",
        "0b1_",
        "0o8",
        "0x1n",
        "32n",
        "1a",
        "12é",
    ]) {
        malformed(invalid, "SYN08");
    }
});

test("quoted text has scalar values, with original ranges including escapes", () => {
    assert.equal(literal('""', "String"), "");
    assert.equal(literal("'a😃b'", "String"), "a😃b");
    assert.equal(literal("'\\x41\\u0042\\u{1f603}\\uD83D\\uDE03'", "String"), "AB😃😃");
    assert.equal(literal('"\\n\\t\\v\\r\\b\\f\\0\\\\"', "String"), "\n\t\v\r\b\f\0\\");
    assert.equal(literal("'\\'\\\"\\\\q'", "String"), "'\"\\q");
    assert.equal(literal('"\\uD83D\\uDE00"', "String"), "😀");
    assert.equal(literal("'ab\\\r\ncd\\\nef\\\u2028g\\\rh\\\u2029i'", "String"), "abcdefghi");
    for (const invalid of [
        "'\\uD800'",
        "'\\uDC00'",
        "'\\uD800b\\uDC00'",
        "'\\u{}'",
        "'\\u{110000}'",
        "'\\xZ0'",
        "'\\1'",
        "'\\08'",
        "'\\u12'",
    ]) {
        malformed(invalid, "SYN10");
    }
    for (const unterminated of ["'", "'open", '"tail\\']) {
        malformed(unterminated, "SYN09");
    }
    const { scanner, reports, cursor } = scan("'abc\\\r\ndef' next");
    assert.equal(scanner.stringValue(), "abcdef");
    assert.equal(scanner.scan(reports), true);
    assert.equal(scanner.lineBefore(), false);
    assert.equal(cursor.lineAt(12).ordinal(), 1);
});

test("an unknown escape marks only the first offending pair and consumes the entire token", () => {
    const prefix = "'🚀\\n";
    for (const escape of ["\\q", "\\z", "\\/", "\\é", "\\🚀"]) {
        malformed(prefix + escape + "tail\\z'", "SYN11", prefix.length, prefix.length + escape.length);
    }
    malformed('"\\q', "SYN09");
    malformed('"\\xG0\\q"', "SYN10");
    const text = '"\\q\\"after" next';
    const { scanner, reports } = scan(text);
    assert.equal(scanner.scan(reports), true);
    assert.equal(tokenName(scanner.kind()), "Word");
    assert.equal(text.slice(scanner.start(), scanner.end()), "next");
    assert.equal(reports.errorCount(), 1);
});

test("angles remain splittable, and unary signs are separate except in the exponent", () => {
    const { scanner, reports } = scan("f<Box<T>>(-128, .1e-2) >> 2 !== +0 / 4");
    const expected: readonly TokenKind[] = [
        "Word",
        "Less",
        "Word",
        "Less",
        "Word",
        "Greater",
        "Greater",
        "LParen",
        "Minus",
        "Integer",
        "Comma",
        "Float",
        "RParen",
        "Greater",
        "Greater",
        "Integer",
        "NotEqual",
        "Plus",
        "Integer",
        "Slash",
        "Integer",
        "End",
    ];
    const actual: TokenKind[] = [];
    for (const kind of expected) {
        actual.push(tokenName(scanner.kind()));
        if (kind !== "End") {
            assert.equal(scanner.scan(reports), true);
        }
    }
    assert.deepEqual(actual, expected);
    assert.equal(reports.errorCount(), 0);
});
