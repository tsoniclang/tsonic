import assert from "node:assert/strict";
import { test } from "node:test";
import { bindModule } from "../../dist/binding/scopes.js";
import { bound, parsed } from "../fixtures/declarations.ts";

const duplicateText = "export function main(): void {}\nfunction main(): void {}\nfunction main(): boolean {}";

test("binds declarations, scopes and export links in authored order", () => {
    const { syntax, bindings } = bound("function helper(): void {}\nexport function main(): void {}\n");
    const helper = bindings.declarationAt(0);
    const main = bindings.declarationAt(1);
    assert.equal(bindings.count(), 2);
    assert.equal(helper.index(), 0);
    assert.equal(main.index(), 1);
    assert.equal(bindings.module().index(), syntax.unit().id().index());
    const moduleScope = bindings.moduleScope();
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
    assert.equal(bindings.blockNode(helperScope).index(), syntax.child(bindings.functionNode(helper), 2).index());
    assert.equal(bindings.blockNode(mainScope).index(), syntax.child(bindings.functionNode(main), 2).index());
    const helperName = syntax.nameId(bindings.nameNode(helper));
    const mainName = syntax.nameId(bindings.nameNode(main));
    assert.equal(helperName.index(), 0);
    assert.equal(bindings.first(helperName).index(), helper.index());
    assert.equal(bindings.first(mainName).index(), main.index());
    assert.equal(bindings.duplicated(helperName), false);
    assert.equal(bindings.duplicated(mainName), false);
    assert.equal(bindings.exported(syntax, helper), false);
    assert.equal(bindings.exported(syntax, main), true);
});

test("duplicate mains report BIND01 against the first declaration", () => {
    const { syntax, reports, bindings } = bound(duplicateText);
    assert.equal(bindings.count(), 3);
    assert.equal(bindings.declarationAt(0).index(), 0);
    assert.equal(bindings.declarationAt(1).index(), 1);
    assert.equal(bindings.declarationAt(2).index(), 2);
    const mainName = syntax.nameId(bindings.nameNode(bindings.declarationAt(0)));
    assert.equal(bindings.first(mainName).index(), 0);
    assert.equal(bindings.duplicated(mainName), true);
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
    const { syntax, reports } = bound("function main(): void {}\nexport function main(): void {}");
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
    const { syntax, reports } = parsed(duplicateText, 0);
    assert.equal(bindModule(syntax, reports) === null, true);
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

test("exported lookup rejects syntax from another module", () => {
    const text = "function helper(): void {}";
    const { bindings } = bound(text);
    const otherSyntax = parsed(text, 100, 7).syntax;
    const declaration = bindings.declarationAt(0);
    assert.throws(() => {
        bindings.exported(otherSyntax, declaration);
    });
});
