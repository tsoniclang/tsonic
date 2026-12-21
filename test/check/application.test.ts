import assert from "node:assert/strict";
import { test } from "node:test";
import { selectApplication } from "../../dist/check/application.js";
import { resolved } from "../fixtures/declarations.ts";

function select(text: string, diagnostics = 0xffff_ffff) {
    const result = resolved(text, diagnostics);
    const selected = selectApplication(result.syntax, result.syntax.file(0), result.bindings, result.headers, result.reports);
    return { ...result, selected };
}

test("empty input rejects missing entry", () => {
    const { syntax, reports, selected } = select("");
    assert.equal(selected === null, true);
    assert.equal(reports.errorCount(), 1);
    const diagnostic = reports.rejection(syntax).at(0);
    assert.equal(diagnostic.code(), "ENTRY01");
    assert.equal(diagnostic.span().start(), 0);
    assert.equal(diagnostic.span().end(), 0);
});

test("private main rejects missing export", () => {
    const { syntax, reports, selected } = select("function main(): void {}");
    assert.equal(selected === null, true);
    assert.equal(reports.errorCount(), 1);
    const diagnostic = reports.rejection(syntax).at(0);
    assert.equal(diagnostic.code(), "ENTRY01");
    assert.equal(diagnostic.span().start(), 9);
    assert.equal(diagnostic.span().end(), 13);
});

test("exported helper rejects absent main", () => {
    const { syntax, reports, selected } = select("export function helper(): void {}");
    assert.equal(selected === null, true);
    assert.equal(reports.errorCount(), 1);
    const diagnostic = reports.rejection(syntax).at(0);
    assert.equal(diagnostic.code(), "ENTRY01");
    assert.equal(diagnostic.span().start(), 33);
    assert.equal(diagnostic.span().end(), 33);
});

test("private helper before exported main selects main", () => {
    const { reports, selected } = select("function helper(): void {} export function main(): void {}");
    assert.equal(reports.errorCount(), 0);
    if (selected === null) assert.fail();
    assert.equal(selected.index(), 1);
});

test("duplicate main keeps binding error and selects none", () => {
    const { syntax, reports, selected } = select("function main(): void {} export function main(): void {}");
    assert.equal(selected === null, true);
    assert.equal(reports.errorCount(), 1);
    const diagnostic = reports.rejection(syntax).at(0);
    assert.equal(diagnostic.code(), "BIND01");
});

test("damaged main suppresses missing entry", () => {
    const { syntax, reports, selected } = select("export function main(): void;");
    assert.equal(selected === null, true);
    assert.equal(reports.errorCount(), 1);
    const diagnostic = reports.rejection(syntax).at(0);
    assert.equal(diagnostic.code(), "SYN04");
});

test("boolean main rejects invalid result", () => {
    const { syntax, reports, selected } = select("export function main(): boolean {}");
    assert.equal(selected === null, true);
    assert.equal(reports.errorCount(), 1);
    const diagnostic = reports.rejection(syntax).at(0);
    assert.equal(diagnostic.code(), "ENTRY02");
    assert.equal(diagnostic.span().start(), 24);
    assert.equal(diagnostic.span().end(), 31);
    assert.equal(diagnostic.expected(), "Void");
    assert.equal(diagnostic.actual(), "Boolean");
});

test("boolean main stops at zero diagnostics", () => {
    const { syntax, reports, selected } = select("export function main(): boolean {}", 0);
    assert.equal(selected === null, true);
    assert.equal(reports.stopped(), true);
    assert.equal(reports.errorCount(), 0);
    assert.throws(() => reports.rejection(syntax), /truncated rejection/);
    assert.equal(reports.limit().site().operation(), "ENTRY02");
});
