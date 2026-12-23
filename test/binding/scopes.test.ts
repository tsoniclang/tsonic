import { exported, resolveHeaders } from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { bound, resolved } from "../fixtures/declarations.ts";

const duplicateText = "export function main(): void {}\nfunction main(): void {}\nfunction main(): boolean {}";

test("binds declarations, scopes and export links in authored order", () => {
    const { syntax, bindings } = bound("function helper(): void {}\nexport function main(): void {}\n");
    const helper = bindings.declarationAt(0);
    const main = bindings.declarationAt(1);
    assert.equal(bindings.count(), 2);
    assert.equal(helper.position, 0);
    assert.equal(main.position, 1);
    assert.equal(syntax.fileOf(bindings.definition(main)).parsed.unit().id().position, 0);
    for (const id of [helper, main]) {
        const body = syntax.child(bindings.definition(id), 2);
        assert.equal(bindings.ownerOf(body)?.position, id.position);
        assert.notEqual(bindings.scopeOf(body).position, bindings.scopeOf(bindings.definition(id)).position);
    }
    const helperName = syntax.nameId(bindings.nameNode(helper));
    const helperNameFamily = bindings.family(helperName);
    assert.ok(helperNameFamily);
    const mainName = syntax.nameId(bindings.nameNode(main));
    const mainNameFamily = bindings.family(mainName);
    assert.ok(mainNameFamily);
    assert.equal(helperName.position, 0);
    assert.equal(bindings.overload(helperNameFamily, 0).position, helper.position);
    assert.equal(bindings.overload(mainNameFamily, 0).position, main.position);
    assert.equal(bindings.family(helperName)?.count(), 1);
    assert.equal(bindings.family(mainName)?.count(), 1);
    assert.equal(exported(bindings.syntax(), bindings.definition(helper)), false);
    assert.equal(exported(bindings.syntax(), bindings.definition(main)), true);
});

test("duplicate mains report BIND01 against the first declaration", () => {
    const { syntax, reports, bindings } = resolved(duplicateText);
    assert.equal(bindings.count(), 3);
    assert.equal(bindings.declarationAt(0).position, 0);
    assert.equal(bindings.declarationAt(1).position, 1);
    assert.equal(bindings.declarationAt(2).position, 2);
    const mainName = syntax.nameId(bindings.nameNode(bindings.declarationAt(0)));
    const mainNameFamily = bindings.family(mainName);
    assert.ok(mainNameFamily);
    assert.equal(bindings.overload(mainNameFamily, 0).position, 0);
    assert.equal(bindings.overload(mainNameFamily, 1).position, 1);
    assert.equal(bindings.overload(mainNameFamily, 2).position, 2);
    assert.equal(bindings.family(mainName)?.count(), 3);
    const diagnostics = reports.rejection(syntax).diagnostics;
    assert.equal(diagnostics.length, 2);
    const second = diagnostics[0];
    const third = diagnostics[1];
    assert.equal(second?.code, "BIND01");
    assert.equal(third?.code, "BIND01");
    assert.equal(second?.site.start, 41);
    assert.equal(second?.site.end, 45);
    assert.equal(third?.site.start, 66);
    assert.equal(third?.site.end, 70);
    assert.equal(second?.related.length, 1);
    assert.equal(third?.related.length, 1);
    assert.equal(second?.related[0]?.start, 16);
    assert.equal(second?.related[0]?.end, 20);
    assert.equal(third?.related[0]?.start, 16);
    assert.equal(third?.related[0]?.end, 20);
});

test("duplicate main reports BIND01 when exported follows private", () => {
    const { syntax, reports } = resolved("function main(): void {}\nexport function main(): void {}");
    const diagnostics = reports.rejection(syntax).diagnostics;
    assert.equal(diagnostics.length, 1);
    const diagnostic = diagnostics[0];
    assert.equal(diagnostic?.code, "BIND01");
    assert.equal(diagnostic?.site.start, 41);
    assert.equal(diagnostic?.site.end, 45);
    assert.equal(diagnostic?.related.length, 1);
    assert.equal(diagnostic?.related[0]?.start, 9);
    assert.equal(diagnostic?.related[0]?.end, 13);
});

test("zero diagnostic capacity stops with BIND01 and retains none", () => {
    const { syntax, bindings, reports } = bound(duplicateText, 0);
    assert.equal(resolveHeaders(bindings, reports) === null, true);
    assert.equal(reports.stopped(), true);
    assert.equal(reports.errorCount(), 0);
    assert.throws(() => reports.rejection(syntax), /truncated rejection/);
    const issue = reports.limit();
    assert.equal(issue.reason, "budget");
    assert.equal(issue.usage.dimension.name, "diagnostics");
    assert.equal(issue.usage.used, 0);
    assert.equal(issue.usage.ceiling, 0);
    assert.equal(issue.charge.operation(), "BIND01");
});

test("parameter bindings shadow module names in one scope and keep the earliest duplicate", () => {
    const text = "function f(h: string, x: string, \\u0068: boolean, h: string): void {}" +
        "function h(x: string, h: boolean): void {}";
    const { bindings, syntax, reports } = bound(text);
    const name = syntax.nameId(bindings.nameNode(bindings.declarationAt(1)));
    const nameFamily = bindings.family(name);
    assert.ok(nameFamily);
    assert.equal(bindings.overload(nameFamily, 0).position, 1);
    const h = bindings.nameNode(bindings.declarationAt(1));
    assert.equal(bindings.originParameter(bindings.definition(bindings.declarationAt(0)), h), 0);
    assert.equal(bindings.originParameter(bindings.definition(bindings.declarationAt(1)), h), 1);
    const rows = reports.rejection(syntax).diagnostics;
    assert.equal(rows.length, 2);
    for (const position of [0, 1]) {
        const report = rows[position];
        assert.equal(report?.code, "BIND01");
        assert.equal(report?.related[0]?.start, 11);
        assert.equal(report?.site.start, position === 0 ? text.indexOf("\\u0068") : text.indexOf("h: string)"));
    }
});

test("exported lookup stays with its original syntax when another module has matching ordinals", () => {
    const first = bound("function helper(): void {}");
    const other = bound("export function helper(): void {}");
    const local = first.bindings.declarationAt(0);
    const published = other.bindings.declarationAt(0);
    assert.equal(local.position, published.position);
    assert.notEqual(first.bindings.syntax(), other.bindings.syntax());
    assert.equal(exported(first.bindings.syntax(), first.bindings.definition(local)), false);
    assert.equal(exported(other.bindings.syntax(), other.bindings.definition(published)), true);
    assert.equal(exported(first.bindings.syntax(), first.bindings.definition(local)), false);
});
