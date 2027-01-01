import {
    Catalog,
    Counter,
    ModuleId,
    ModuleKey,
    Reports,
    Scanner,
    SourceCursor,
    type TokenKind,
    SourcePaths,
    UnitSource,
    budgetWork,
    decodeSource,
    leftValue,
    tokenName,
} from "../owners/client.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { limitsOf } from "../fixtures/project.ts";

interface ExpectedToken {
    readonly kind: TokenKind;
    readonly start: number;
    readonly end: number;
    readonly lineBefore: boolean;
}

function makeUnit(text: string): UnitSource {
    const source = leftValue(decodeSource(new TextEncoder().encode(text), 0xffff_ffff));
    return new UnitSource(
        new ModuleId(0),
        new ModuleKey("app", "entry", 0),
        new SourcePaths("entry.ts", "entry.ts", "entry.ts"),
        source,
        null,
    );
}

function makeScanner(
    text: string,
    diagnostics: number = 0xffff_ffff,
): { scanner: Scanner; cursor: SourceCursor; reports: Reports } {
    const unit = makeUnit(text);
    const cursor = new SourceCursor(unit.text());
    return {
        cursor,
        scanner: new Scanner(unit.key(), unit.text(), cursor),
        reports: new Reports(limitsOf({ diagnostics }), new Counter(budgetWork, 0xffff_ffff)),
    };
}

function expectToken(scanner: Scanner, reports: Reports, expected: ExpectedToken): void {
    assert.equal(scanner.scan(reports), true);
    assert.equal(tokenName(scanner.kind()), expected.kind);
    assert.equal(scanner.start(), expected.start);
    assert.equal(scanner.end(), expected.end);
    assert.equal(scanner.lineBefore(), expected.lineBefore);
}

function advanceToEnd(scanner: Scanner, reports: Reports): void {
    for (let step = 0; step < 10; step++) {
        assert.equal(scanner.scan(reports), true);
        if (tokenName(scanner.kind()) === "End") {
            return;
        }
    }
    assert.fail("Expected EOF after the nine-token declaration");
}

test("lookahead and bookmarks keep their tokens across scanner changes", () => {
    const { scanner, reports } = makeScanner('n\\u0061me "value" +');
    assert.equal(scanner.scan(reports), true);
    assert.equal(tokenName(scanner.kind()), "Word");
    assert.equal(scanner.spelling(), "name");
    const saved = scanner.bookmark();
    const next = scanner.followingWord();
    assert.ok(next);
    assert.equal(tokenName(next.terminal), "String");
    assert.equal(scanner.spelling(), "name");
    assert.equal(scanner.scan(reports), true);
    assert.equal(scanner.stringValue(), "value");
    assert.equal(scanner.scan(reports), true);
    assert.equal(tokenName(scanner.kind()), "Plus");
    assert.equal(tokenName(next.terminal), "String");
    scanner.restore(saved);
    assert.equal(tokenName(scanner.kind()), "Word");
    assert.equal(scanner.spelling(), "name");
    assert.equal(scanner.scan(reports), true);
    assert.equal(tokenName(scanner.kind()), "String");
    assert.equal(scanner.stringValue(), "value");
});

test("scanner reports exact tokens for a complete declaration", () => {
    const { scanner, reports } = makeScanner("export function main(): void {}");
    const expected: readonly ExpectedToken[] = [
        { kind: "Export", start: 0, end: 6, lineBefore: false },
        { kind: "Function", start: 7, end: 15, lineBefore: false },
        { kind: "Word", start: 16, end: 20, lineBefore: false },
        { kind: "LParen", start: 20, end: 21, lineBefore: false },
        { kind: "RParen", start: 21, end: 22, lineBefore: false },
        { kind: "Colon", start: 22, end: 23, lineBefore: false },
        { kind: "Void", start: 24, end: 28, lineBefore: false },
        { kind: "LBrace", start: 29, end: 30, lineBefore: false },
        { kind: "RBrace", start: 30, end: 31, lineBefore: false },
        { kind: "End", start: 31, end: 31, lineBefore: false },
    ];
    for (const token of expected) {
        expectToken(scanner, reports, token);
    }
    expectToken(scanner, reports, { kind: "End", start: 31, end: 31, lineBefore: false });
    assert.equal(reports.hasErrors(), false);
});

test("scanner skips line comments and preserves source coordinates", () => {
    const { scanner, reports, cursor } = makeScanner("//😃\r\n" + "export function main(): void {}");
    expectToken(scanner, reports, { kind: "Export", start: 6, end: 12, lineBefore: true });
    expectToken(scanner, reports, { kind: "Function", start: 13, end: 21, lineBefore: false });
    expectToken(scanner, reports, { kind: "Word", start: 22, end: 26, lineBefore: false });
    assert.equal(cursor.position(), 26);
    assert.equal(cursor.mark().bytes, 28);
    advanceToEnd(scanner, reports);
    assert.equal(cursor.position(), 37);
    assert.equal(cursor.mark().bytes, 39);
    assert.equal(cursor.lineAt(22).ordinal(), 1);
    assert.equal(cursor.lineAt(22).column(), 16);
});

test("scanner skips block comments without producing tokens", () => {
    const { scanner, reports } = makeScanner("export/*α*/function main():void{/*😃*/}");
    expectToken(scanner, reports, { kind: "Export", start: 0, end: 6, lineBefore: false });
    expectToken(scanner, reports, { kind: "Function", start: 11, end: 19, lineBefore: false });
    expectToken(scanner, reports, { kind: "Word", start: 20, end: 24, lineBefore: false });
    expectToken(scanner, reports, { kind: "LParen", start: 24, end: 25, lineBefore: false });
    expectToken(scanner, reports, { kind: "RParen", start: 25, end: 26, lineBefore: false });
    expectToken(scanner, reports, { kind: "Colon", start: 26, end: 27, lineBefore: false });
    expectToken(scanner, reports, { kind: "Void", start: 27, end: 31, lineBefore: false });
    expectToken(scanner, reports, { kind: "LBrace", start: 31, end: 32, lineBefore: false });
    expectToken(scanner, reports, { kind: "RBrace", start: 38, end: 39, lineBefore: false });
    expectToken(scanner, reports, { kind: "End", start: 39, end: 39, lineBefore: false });
});

test("scanner reads each maximal word before keyword comparison", () => {
    const { scanner, reports } = makeScanner("exported main2 functionName");
    const expected: readonly ExpectedToken[] = [
        { kind: "Word", start: 0, end: 8, lineBefore: false },
        { kind: "Word", start: 9, end: 14, lineBefore: false },
        { kind: "Word", start: 15, end: 27, lineBefore: false },
        { kind: "End", start: 27, end: 27, lineBefore: false },
    ];
    for (const token of expected) {
        expectToken(scanner, reports, token);
    }
});

test("scanner skips every named whitespace but not next line", () => {
    let namedWhitespace = "\t\u000B\u000C \u00A0\u1680\u202F\u205F\u3000\uFEFF";
    for (let codePoint = 0x2000; codePoint <= 0x200a; codePoint += 1) {
        namedWhitespace += String.fromCodePoint(codePoint);
    }
    const skipped = makeScanner(namedWhitespace + "word");
    expectToken(skipped.scanner, skipped.reports, {
        kind: "Word",
        start: namedWhitespace.length,
        end: namedWhitespace.length + 4,
        lineBefore: false,
    });
    const nextLine = makeScanner("\u0085word");
    expectToken(nextLine.scanner, nextLine.reports, { kind: "Other", start: 0, end: 1, lineBefore: false });
    expectToken(nextLine.scanner, nextLine.reports, { kind: "Word", start: 1, end: 5, lineBefore: false });
});

test("scanner marks line breaks outside and inside comments", () => {
    const prefixes = ["\n", "\r", "\r\n", "\u2028", "\u2029", "/*\r\n*/"];
    for (const prefix of prefixes) {
        const { scanner, reports } = makeScanner(prefix + "word");
        expectToken(scanner, reports, {
            kind: "Word",
            start: prefix.length,
            end: prefix.length + 4,
            lineBefore: true,
        });
    }
});

test("scanner reports an unterminated comment once and stabilizes at end", () => {
    const { scanner, reports } = makeScanner("/*tail");
    assert.equal(reports.hasErrors(), false);
    expectToken(scanner, reports, { kind: "Error", start: 0, end: 6, lineBefore: false });
    assert.equal(reports.hasErrors(), true);
    expectToken(scanner, reports, { kind: "End", start: 6, end: 6, lineBefore: false });
    expectToken(scanner, reports, { kind: "End", start: 6, end: 6, lineBefore: false });
});

test("scanner handles solitary slashes and comments ending at input end", () => {
    const slash = makeScanner("/");
    expectToken(slash.scanner, slash.reports, { kind: "Slash", start: 0, end: 1, lineBefore: false });
    expectToken(slash.scanner, slash.reports, { kind: "End", start: 1, end: 1, lineBefore: false });
    for (const text of ["//tail", "/*tail*/"]) {
        const { scanner, reports } = makeScanner(text);
        expectToken(scanner, reports, { kind: "End", start: text.length, end: text.length, lineBefore: false });
    }
    for (const suffix of ["//tail", "/*tail*/"]) {
        const text = "export function main(): void {}" + suffix;
        const { scanner, reports } = makeScanner(text);
        advanceToEnd(scanner, reports);
        assert.equal(scanner.start(), text.length);
        assert.equal(scanner.end(), text.length);
    }
});

test("scanner keeps a non-BMP scalar in one unsupported token", () => {
    const { scanner, reports } = makeScanner("😃");
    expectToken(scanner, reports, { kind: "Other", start: 0, end: 2, lineBefore: false });
    expectToken(scanner, reports, { kind: "End", start: 2, end: 2, lineBefore: false });
});

test("scanner refuses the first diagnostic when the diagnostic cap is zero", () => {
    const nul = makeScanner("\0tail", 0);
    assert.equal(nul.reports.stopped(), false);
    assert.equal(nul.scanner.scan(nul.reports), false);
    assert.equal(nul.reports.stopped(), true);
    assert.equal(nul.scanner.position(), 1);
    assert.equal(nul.reports.errorCount(), 0);
    assert.equal(nul.scanner.scan(nul.reports), false);
    assert.equal(nul.reports.limit(new Catalog()).charge.operation(), "SYN02");
    assert.equal(nul.scanner.position(), 1);
    const comment = makeScanner("/*", 0);
    assert.equal(comment.scanner.scan(comment.reports), false);
    assert.equal(comment.reports.stopped(), true);
    assert.equal(comment.scanner.position(), 2);
    assert.equal(comment.reports.limit(new Catalog()).charge.operation(), "SYN01");
});

test("scanner does not prefetch a malformed comment after a closing brace", () => {
    const { scanner, reports } = makeScanner("}/*");
    expectToken(scanner, reports, { kind: "RBrace", start: 0, end: 1, lineBefore: false });
    assert.equal(scanner.position(), 1);
    assert.equal(reports.hasErrors(), false);
    expectToken(scanner, reports, { kind: "Error", start: 1, end: 3, lineBefore: false });
    assert.equal(reports.hasErrors(), true);
});
