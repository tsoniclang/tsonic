import assert from "node:assert/strict";
import { test } from "node:test";
import { Limited, ProjectLimits, Rejected } from "../reader/client.mjs";
import { check, evaluation } from "../fixtures/consumer.ts";

const prefix = "export function main():void{let table:int32=3;";

function expectFirst(text: string, expected: string, actual: string, token: string) {
    const outcome = check(prefix + text + "}");
    assert.equal(outcome.kind(), Rejected, text);
    assert.throws(() => outcome.program());
    const diagnostics = outcome.diagnostics();
    assert.equal(diagnostics.count(), 1, text);
    const issue = diagnostics.at(0);
    assert.equal(issue.diagnosticPath(), "src/entry.ts");
    assert.equal(issue.code(), "SYN03", text);
    assert.equal(issue.expected(), expected, text);
    assert.equal(issue.actual(), actual, text);
    const start = prefix.length + text.lastIndexOf(token);
    assert.deepEqual([issue.span().start(), issue.span().end()], [start, start + token.length], text);
}

test("malformed index elements report the precise first unexpected token", () => {
    expectFirst("table[]", "Expression", "RBracket", "]");
    expectFirst("table[ ]", "Expression", "RBracket", "]");
    expectFirst("table[0;", "RBracket", "Semicolon", ";");
    expectFirst("table[0,1]", "RBracket", "Comma", ",");
    expectFirst("table[(1]", "RParen", "RBracket", "]");
});

test("a zero diagnostic cap stops at that same first error", () => {
    const text = prefix + "table[]}";
    const full = check(text);
    assert.equal(full.kind(), Rejected);
    const first = full.diagnostics().at(0).span();
    const limits = new ProjectLimits(0xffff_ffff, 0xffff_ffff, 0xffff_ffff, 0, 0xffff_ffff,
        0xffff_ffff, 0xffff_ffff, evaluation);
    const outcome = check(text, limits);
    assert.equal(outcome.kind(), Limited);
    assert.throws(() => outcome.program());
    assert.throws(() => outcome.diagnostics());
    const issue = outcome.limit();
    assert.equal(issue.dimension(), "diagnostics");
    assert.equal(issue.site().operation(), "SYN03");
    const span = issue.site().span();
    assert.ok(span !== null);
    assert.deepEqual([span.start(), span.end()], [first.start(), first.end()]);
});
