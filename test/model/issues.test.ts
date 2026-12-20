import { test } from "node:test";
import assert from "node:assert/strict";
import { Finding, type SourceIndex } from "../../dist/model/issues.js";
import type { UnitSource } from "../../dist/model/project.js";
import { SourceCursor } from "../../dist/model/source.js";
import { Span } from "../../dist/model/span.js";
import { reportsFor, unitOf } from "../fixtures/unit.ts";

function linesFor(unit: UnitSource): SourceIndex {
    const cursor = new SourceCursor(unit.text());
    while (cursor.read() !== null) {}
    return {
        fileFor: () => ({
            unit: () => unit,
            lineAt: offset => cursor.lineAt(offset).ordinal(),
            columnAt: offset => cursor.columnAt(offset),
        }),
    };
}

function spanStart(span: Span | null): number {
    if (span === null) assert.fail("Missing span");
    return span.start();
}

const sourceText = "export function main(): boolean {}";
const sourceKey = unitOf(sourceText).key();
const resultSpan = new Span(sourceKey, 24, 31);
const bodySpan = new Span(sourceKey, 33, 34);

test("zero diagnostic capacity stops at BODY01 without retaining it", () => {
    const unit = unitOf(sourceText);
    const reports = reportsFor(unit, 0xffffffff, 0);
    const bodyFinding = Finding.fallthrough(bodySpan, resultSpan, "Boolean");
    const entryFinding = Finding.entryResult(resultSpan, "Boolean");

    assert.equal(reports.report(bodyFinding), false);
    assert.equal(reports.stopped(), true);
    assert.equal(reports.hasErrors(), false);
    assert.equal(reports.errorCount(), 0);
    const firstStop = reports.limit();
    assert.equal(firstStop.kind(), "budget");
    assert.equal(firstStop.dimension(), "diagnostics");
    assert.equal(firstStop.used(), 0);
    assert.equal(firstStop.requested(), 1);
    assert.equal(firstStop.ceiling(), 0);
    assert.equal(firstStop.site().operation(), "BODY01");
    assert.equal(spanStart(firstStop.site().span()), 33);

    assert.equal(reports.report(entryFinding), false);
    assert.equal(reports.admitNodes("module", 1, new Span(unit.key(), 0, 0)), false);
    assert.strictEqual(reports.limit(), firstStop);
    assert.equal(reports.errorCount(), 0);
    assert.equal(reports.nodeCount(), 0);
    assert.throws(() => reports.rejection(linesFor(unit)), /truncated rejection/);
});

test("one diagnostic capacity retains BODY01 and stops at ENTRY02", () => {
    const unit = unitOf(sourceText);
    const reports = reportsFor(unit, 0xffffffff, 1);
    const bodyFinding = Finding.fallthrough(bodySpan, resultSpan, "Boolean");
    const entryFinding = Finding.entryResult(resultSpan, "Boolean");

    assert.equal(reports.report(bodyFinding), true);
    assert.equal(reports.stopped(), false);
    assert.equal(reports.hasErrors(), true);
    assert.equal(reports.errorCount(), 1);
    assert.equal(reports.report(entryFinding), false);
    assert.equal(reports.stopped(), true);
    const firstStop = reports.limit();
    assert.equal(firstStop.kind(), "budget");
    assert.equal(firstStop.dimension(), "diagnostics");
    assert.equal(firstStop.used(), 1);
    assert.equal(firstStop.requested(), 1);
    assert.equal(firstStop.ceiling(), 1);
    assert.equal(firstStop.site().operation(), "ENTRY02");
    assert.equal(spanStart(firstStop.site().span()), 24);

    assert.equal(reports.report(entryFinding), false);
    assert.equal(reports.admitNodes("module", 1, new Span(unit.key(), 0, 0)), false);
    assert.strictEqual(reports.limit(), firstStop);
    assert.equal(reports.errorCount(), 1);
    assert.equal(reports.nodeCount(), 0);
    assert.throws(() => reports.rejection(linesFor(unit)), /truncated rejection/);
});

test("two diagnostic capacity publishes sorted ENTRY02 and BODY01", () => {
    const unit = unitOf(sourceText);
    const reports = reportsFor(unit, 0xffffffff, 2);
    const bodyFinding = Finding.fallthrough(bodySpan, resultSpan, "Boolean");
    const entryFinding = Finding.entryResult(resultSpan, "Boolean");

    assert.equal(reports.report(bodyFinding), true);
    assert.equal(reports.report(entryFinding), true);
    assert.equal(reports.stopped(), false);
    assert.equal(reports.errorCount(), 2);
    assert.equal(reports.nodeCount(), 0);

    const rejection = reports.rejection(linesFor(unit));
    assert.equal(rejection.count(), 2);
    const firstDiagnostic = rejection.at(0);
    const secondDiagnostic = rejection.at(1);
    assert.equal(firstDiagnostic.code(), "ENTRY02");
    assert.equal(firstDiagnostic.span().start(), 24);
    assert.equal(firstDiagnostic.expected(), "Void");
    assert.equal(firstDiagnostic.actual(), "Boolean");
    assert.equal(secondDiagnostic.code(), "BODY01");
    assert.equal(secondDiagnostic.span().start(), 33);
    assert.equal(secondDiagnostic.expected(), "Boolean");
    assert.equal(secondDiagnostic.actual(), "Fallthrough");
    assert.equal(secondDiagnostic.related().count(), 1);
    assert.equal(secondDiagnostic.related().at(0).span().start(), 24);
    assert.equal(secondDiagnostic.related().at(0).span().end(), 31);
});

test("reverse BIND01 attempts sort by span and keep first name as related", () => {
    const text = "// 😀\r\nfunction alpha(): void {} function alpha(): void {} function alpha(): void {}";
    const unit = unitOf(text);
    const reports = reportsFor(unit);
    const firstName = new Span(unit.key(), 16, 21);
    const secondName = new Span(unit.key(), 42, 47);
    const thirdName = new Span(unit.key(), 68, 73);

    assert.equal(reports.report(Finding.duplicate(thirdName, firstName)), true);
    assert.equal(reports.report(Finding.duplicate(secondName, firstName)), true);
    const rejection = reports.rejection(linesFor(unit));
    assert.equal(rejection.count(), 2);
    const firstDiagnostic = rejection.at(0);
    const secondDiagnostic = rejection.at(1);
    assert.equal(firstDiagnostic.code(), "BIND01");
    assert.equal(secondDiagnostic.code(), "BIND01");
    assert.equal(firstDiagnostic.span().start(), 42);
    assert.equal(secondDiagnostic.span().start(), 68);
    assert.equal(firstDiagnostic.line(), 1);
    assert.equal(firstDiagnostic.column(), 35);
    assert.equal(firstDiagnostic.related().count(), 1);
    assert.equal(firstDiagnostic.related().at(0).span().start(), 16);
    assert.equal(firstDiagnostic.related().at(0).span().end(), 21);
    assert.equal(firstDiagnostic.related().at(0).line(), 1);
    assert.equal(firstDiagnostic.related().at(0).column(), 9);
    assert.equal(secondDiagnostic.related().at(0).span().start(), 16);
});
