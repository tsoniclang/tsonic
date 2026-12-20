import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveHeaders } from "../../dist/signatures/headers.js";
import { bound, parsed, resolved } from "../fixtures/declarations.ts";

const duplicateText = "export function main(): void {}\nfunction main(): void {}\nfunction main(): boolean {}";

test("binds declarations, scopes and export links in authored order", () => {
    const { syntax, bindings } = bound("function helper(): void {}\nexport function main(): void {}\n");
    const helper = bindings.declarationAt(0);
    const main = bindings.declarationAt(1);
    assert.equal(bindings.count(), 2);
    assert.equal(helper.index(), 0);
    assert.equal(main.index(), 1);
    assert.equal(syntax.fileOf(bindings.definition(main)).parsed.unit().id().index(), 0);
    const moduleScope = bindings.moduleScope(main);
    assert.equal(moduleScope.index(), 0);
    assert.equal(bindings.ownerOf(moduleScope), null);
    const helperScope = bindings.blockScope(helper);
    const mainScope = bindings.blockScope(main);
    const helperOwner = bindings.ownerOf(helperScope);
    const mainOwner = bindings.ownerOf(mainScope);
    if (helperOwner === null) assert.fail("Missing helper owner");
    if (mainOwner === null) assert.fail("Missing main owner");
    assert.equal(helperOwner.index(), helper.index());
    assert.equal(mainOwner.index(), main.index());
    assert.equal(bindings.blockNode(helperScope).index(), syntax.child(bindings.definition(helper), 2).index());
    assert.equal(bindings.blockNode(mainScope).index(), syntax.child(bindings.definition(main), 2).index());
    const helperName = syntax.nameId(bindings.nameNode(helper));
    const mainName = syntax.nameId(bindings.nameNode(main));
    assert.equal(helperName.index(), 0);
    assert.equal(bindings.first(helperName)?.index(), helper.index());
    assert.equal(bindings.first(mainName)?.index(), main.index());
    assert.equal(bindings.next(helper) === null, true);
    assert.equal(bindings.next(main) === null, true);
    assert.equal(bindings.exported(syntax, helper), false);
    assert.equal(bindings.exported(syntax, main), true);
});

test("duplicate mains report BIND01 against the first declaration", () => {
    const { syntax, reports, bindings } = resolved(duplicateText);
    assert.equal(bindings.count(), 3);
    assert.equal(bindings.declarationAt(0).index(), 0);
    assert.equal(bindings.declarationAt(1).index(), 1);
    assert.equal(bindings.declarationAt(2).index(), 2);
    const mainName = syntax.nameId(bindings.nameNode(bindings.declarationAt(0)));
    assert.equal(bindings.first(mainName)?.index(), 0);
    assert.equal(bindings.next(bindings.declarationAt(0))?.index(), 1);
    assert.equal(bindings.next(bindings.declarationAt(1))?.index(), 2);
    assert.equal(bindings.next(bindings.declarationAt(2)) === null, true);
    const diagnostics = reports.rejection(syntax);
    assert.equal(diagnostics.count(), 2);
    const second = diagnostics.at(0);
    const third = diagnostics.at(1);
    assert.equal(second.code(), "BIND01");
    assert.equal(third.code(), "BIND01");
    assert.equal(second.span().start(), 41);
    assert.equal(second.span().end(), 45);
    assert.equal(third.span().start(), 66);
    assert.equal(third.span().end(), 70);
    assert.equal(second.related().count(), 1);
    assert.equal(third.related().count(), 1);
    assert.equal(second.related().at(0).span().start(), 16);
    assert.equal(second.related().at(0).span().end(), 20);
    assert.equal(third.related().at(0).span().start(), 16);
    assert.equal(third.related().at(0).span().end(), 20);
});

test("duplicate main reports BIND01 when exported follows private", () => {
    const { syntax, reports } = resolved("function main(): void {}\nexport function main(): void {}");
    const diagnostics = reports.rejection(syntax);
    assert.equal(diagnostics.count(), 1);
    const diagnostic = diagnostics.at(0);
    assert.equal(diagnostic.code(), "BIND01");
    assert.equal(diagnostic.span().start(), 41);
    assert.equal(diagnostic.span().end(), 45);
    assert.equal(diagnostic.related().count(), 1);
    assert.equal(diagnostic.related().at(0).span().start(), 9);
    assert.equal(diagnostic.related().at(0).span().end(), 13);
});

test("zero diagnostic capacity stops with BIND01 and retains none", () => {
    const { syntax, bindings, reports } = bound(duplicateText, 0);
    assert.equal(resolveHeaders(syntax, bindings, reports) === null, true);
    assert.equal(reports.stopped(), true);
    assert.equal(reports.errorCount(), 0);
    assert.throws(() => reports.rejection(syntax), /truncated rejection/);
    const issue = reports.limit();
    assert.equal(issue.kind(), "budget");
    assert.equal(issue.dimension(), "diagnostics");
    assert.equal(issue.used(), 0);
    assert.equal(issue.ceiling(), 0);
    assert.equal(issue.site().operation(), "BIND01");
});

test("parameter bindings shadow module names in one scope and keep the earliest duplicate", () => {
    const text = "function f(h: string, x: string, \\u0068: boolean, h: string): void {}" +
        "function h(x: string, h: boolean): void {}";
    const { bindings, syntax, reports } = bound(text);
    const name = syntax.nameId(bindings.nameNode(bindings.declarationAt(1)));
    const first = bindings.blockScope(bindings.declarationAt(0));
    const second = bindings.blockScope(bindings.declarationAt(1));
    assert.equal(bindings.first(name)?.index(), 1);
    assert.equal(bindings.parameterPosition(first, name), 0);
    assert.equal(bindings.parameterPosition(second, name), 1);
    assert.equal(bindings.parameterPosition(bindings.moduleScope(bindings.declarationAt(0)), name), null);
    const rows = reports.rejection(syntax);
    assert.equal(rows.count(), 2);
    for (const position of [0, 1]) {
        const report = rows.at(position);
        assert.equal(report.code(), "BIND01");
        assert.equal(report.related().at(0).span().start(), 11);
        assert.equal(report.span().start(), position === 0 ? text.indexOf("\\u0068") : text.indexOf("h: string)"));
    }
});

test("exported lookup rejects syntax from another module", () => {
    const text = "function helper(): void {}";
    const { bindings } = bound(text);
    const otherSyntax = parsed(text, 100, 7).syntax;
    const declaration = bindings.declarationAt(0);
    assert.throws(() => {
        bindings.exported(otherSyntax, declaration);
    });
});
