import {
    Catalog,
    Finding,
    type Reports,
    SourceCursor,
    type UnitSource,
    chargeModule,
    kindBoolean,
    newSpan,
    unitRejection,
} from "../owners/client.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { reportsFor, unitOf } from "../fixtures/unit.ts";

function unitDiagnostics(reports: Reports, unit: UnitSource) {
    const cursor = new SourceCursor(unit.text());
    while (cursor.read() !== null) {}
    return unitRejection(reports, unit, cursor);
}

const sourceText = "export function main(): boolean {}";
const sourceKey = unitOf(sourceText).key();
const resultSpan = newSpan(sourceKey, 24, 31);
const bodySpan = newSpan(sourceKey, 33, 34);

test("zero diagnostic capacity stops at BODY01 without retaining it", () => {
    const unit = unitOf(sourceText);
    const reports = reportsFor(unit, 0xffffffff, 0);
    const bodyFinding = Finding.fallthrough(bodySpan, resultSpan, kindBoolean);
    const entryFinding = Finding.entryResult(resultSpan, kindBoolean);

    assert.equal(reports.report(bodyFinding), false);
    assert.equal(reports.stopped(), true);
    assert.equal(reports.hasErrors(), false);
    assert.equal(reports.errorCount(), 0);
    assert.equal(reports.report(entryFinding), false);
    assert.equal(reports.admitNodes(chargeModule, 1, newSpan(unit.key(), 0, 0)), false);
    assert.throws(() => unitDiagnostics(reports, unit), /truncated rejection/);
    const firstStop = reports.limit(new Catalog());
    assert.equal(firstStop.reason, "budget");
    assert.equal(firstStop.usage.dimension.name, "diagnostics");
    assert.equal(firstStop.usage.used, 0);
    assert.equal(firstStop.requested, 1n);
    assert.equal(firstStop.usage.ceiling, 0);
    assert.equal(firstStop.charge.operation(), "BODY01");
    assert.equal(firstStop.charge.extent(0)?.start, 33);

    assert.equal(reports.errorCount(), 0);
    assert.equal(reports.nodeCount(), 0);
});

test("one diagnostic capacity retains BODY01 and stops at ENTRY02", () => {
    const unit = unitOf(sourceText);
    const reports = reportsFor(unit, 0xffffffff, 1);
    const bodyFinding = Finding.fallthrough(bodySpan, resultSpan, kindBoolean);
    const entryFinding = Finding.entryResult(resultSpan, kindBoolean);

    assert.equal(reports.report(bodyFinding), true);
    assert.equal(reports.stopped(), false);
    assert.equal(reports.hasErrors(), true);
    assert.equal(reports.errorCount(), 1);
    assert.equal(reports.report(entryFinding), false);
    assert.equal(reports.stopped(), true);
    assert.equal(reports.report(entryFinding), false);
    assert.equal(reports.admitNodes(chargeModule, 1, newSpan(unit.key(), 0, 0)), false);
    assert.throws(() => unitDiagnostics(reports, unit), /truncated rejection/);
    const firstStop = reports.limit(new Catalog());
    assert.equal(firstStop.reason, "budget");
    assert.equal(firstStop.usage.dimension.name, "diagnostics");
    assert.equal(firstStop.usage.used, 1);
    assert.equal(firstStop.requested, 1n);
    assert.equal(firstStop.usage.ceiling, 1);
    assert.equal(firstStop.charge.operation(), "ENTRY02");
    assert.equal(firstStop.charge.extent(0)?.start, 24);

    assert.equal(reports.errorCount(), 1);
    assert.equal(reports.nodeCount(), 0);
});

test("two diagnostic capacity publishes sorted ENTRY02 and BODY01", () => {
    const unit = unitOf(sourceText);
    const reports = reportsFor(unit, 0xffffffff, 2);
    const bodyFinding = Finding.fallthrough(bodySpan, resultSpan, kindBoolean);
    const entryFinding = Finding.entryResult(resultSpan, kindBoolean);

    assert.equal(reports.report(bodyFinding), true);
    assert.equal(reports.report(entryFinding), true);
    assert.equal(reports.stopped(), false);
    assert.equal(reports.errorCount(), 2);
    assert.equal(reports.nodeCount(), 0);

    const rejection = unitDiagnostics(reports, unit).diagnostics;
    assert.equal(rejection.length, 2);
    const firstDiagnostic = rejection[0];
    const secondDiagnostic = rejection[1];
    assert.equal(firstDiagnostic?.code, "ENTRY02");
    assert.equal(firstDiagnostic?.site.start, 24);
    assert.equal(firstDiagnostic?.expected, "Void");
    assert.equal(firstDiagnostic?.actual, "Boolean");
    assert.equal(secondDiagnostic?.code, "BODY01");
    assert.equal(secondDiagnostic?.site.start, 33);
    assert.equal(secondDiagnostic?.expected, "Boolean");
    assert.equal(secondDiagnostic?.actual, "Fallthrough");
    assert.equal(secondDiagnostic?.related.length, 1);
    assert.equal(secondDiagnostic?.related[0]?.start, 24);
    assert.equal(secondDiagnostic?.related[0]?.end, 31);
});

test("equal primary spans use code priority before the first related span", () => {
    const unit = unitOf(sourceText);
    const reports = reportsFor(unit);
    const early = newSpan(unit.key(), 7, 15);
    const late = newSpan(unit.key(), 16, 20);
    assert.equal(reports.report(Finding.entryResult(resultSpan, kindBoolean)), true);
    assert.equal(reports.report(Finding.duplicate(resultSpan, late)), true);
    assert.equal(reports.report(Finding.duplicate(resultSpan, early)), true);
    const findings = unitDiagnostics(reports, unit).diagnostics;
    assert.equal(findings.length, 3);
    assert.equal(findings[0]?.code, "BIND01");
    assert.equal(findings[0]?.related[0]?.start, 7);
    assert.equal(findings[1]?.code, "BIND01");
    assert.equal(findings[1]?.related[0]?.start, 16);
    assert.equal(findings[2]?.code, "ENTRY02");
});

test("reverse BIND01 attempts sort by span and keep first name as related", () => {
    const text = "// 😀\r\nfunction alpha(): void {} function alpha(): void {} function alpha(): void {}";
    const unit = unitOf(text);
    const reports = reportsFor(unit);
    const firstName = newSpan(unit.key(), 16, 21);
    const secondName = newSpan(unit.key(), 42, 47);
    const thirdName = newSpan(unit.key(), 68, 73);

    assert.equal(reports.report(Finding.duplicate(thirdName, firstName)), true);
    assert.equal(reports.report(Finding.duplicate(secondName, firstName)), true);
    const rejection = unitDiagnostics(reports, unit).diagnostics;
    assert.equal(rejection.length, 2);
    const firstDiagnostic = rejection[0];
    const secondDiagnostic = rejection[1];
    assert.equal(firstDiagnostic?.code, "BIND01");
    assert.equal(secondDiagnostic?.code, "BIND01");
    assert.equal(firstDiagnostic?.site.start, 42);
    assert.equal(secondDiagnostic?.site.start, 68);
    assert.equal(firstDiagnostic?.site.line, 1);
    assert.equal(firstDiagnostic?.site.column, 35);
    assert.equal(firstDiagnostic?.related.length, 1);
    assert.equal(firstDiagnostic?.related[0]?.start, 16);
    assert.equal(firstDiagnostic?.related[0]?.end, 21);
    assert.equal(firstDiagnostic?.related[0]?.line, 1);
    assert.equal(firstDiagnostic?.related[0]?.column, 9);
    assert.equal(secondDiagnostic?.related[0]?.start, 16);
});
