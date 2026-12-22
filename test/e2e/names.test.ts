import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good } from "../fixtures/consumer.ts";

test("raw spelling remains in source but only the decoded name selects an entry", () => {
    const text = "export function ma\\u0069n(): void {}";
    const outcome = check(text);
    assert.equal(outcome.kind(), Accepted);
    const program = outcome.program();
    const unit = program.source(program.root().module()).value();
    const entry = program.entry(program.root().entry()).value();
    const declaration = program.declaration(entry.declaration()).value();
    const name = unit.node(declaration.nameNode()).value();
    assert.equal(unit.text(), text);
    assert.deepEqual([name.span().start(), name.span().end()], [16, 25]);
    assert.deepEqual([entry.name(), declaration.name(), name.name()], ["main", "main", "main"]);
    assert.equal(check("export function \\u{6d}a\\u0069\\u{6E}(): void {}").kind(), Accepted);
    const both = check(text + "\n" + good);
    assert.equal(both.kind(), Rejected);
    assert.equal(both.diagnostics().count(), 1);
    const duplicate = both.diagnostics().at(0);
    const earlier = duplicate.related().at(0).span();
    assert.deepEqual([duplicate.code(), duplicate.span().start(), duplicate.span().end()], ["BIND01", 53, 57]);
    assert.deepEqual([earlier.start(), earlier.end()], [16, 25]);
});

test("non-BMP, combining and escaped spellings retain their own identities without normalization", () => {
    const prefix = "function 𐐀(): void {}\r\n";
    const text = prefix + "function é(): void {}\nfunction e\u0301(): void {}\n" + good;
    const program = check(text).program();
    assert.equal(program.entries().count(), 4);
    const names = Array.from({ length: 4 }, (_, index) => program.entry(program.entries().at(index)).value().name());
    assert.deepEqual(names, ["𐐀", "é", "e\u0301", "main"]);
    const duplicate = check(prefix + "function \\u{10400}(): void {}\n" + good).diagnostics();
    assert.equal(duplicate.count(), 1);
    const issue = duplicate.at(0);
    assert.deepEqual([issue.code(), issue.line(), issue.column()], ["BIND01", 1, 9]);
    const site = issue.related().at(0);
    assert.deepEqual([site.line(), site.column(), site.span().start(), site.span().end()], [0, 9, 9, 11]);
    const spelling = check("function \\u0069f(): void {}\n" + good).diagnostics().at(0);
    assert.deepEqual([spelling.code(), spelling.spelling()], ["SYN05", "if"]);
});

test("escaped punctuation and incomplete escapes cannot smuggle an identifier prefix", () => {
    for (const spelling of ["\\u0031x", "main\\u0021", "\\uD800", "main\\u{}", "ma\\x69n", "main\\u{110000}"]) {
        const outcome = check("export function " + spelling + "(): void {}");
        assert.equal(outcome.kind(), Rejected);
        const issue = outcome.diagnostics().at(0);
        assert.deepEqual([issue.code(), issue.span().start()], ["SYN07", 16], spelling);
    }
    assert.equal(check("\\u0065xport function main(): void {}").kind(), Rejected);
});
