import { formBindingName, formBlock, formFunction, formModule, formVoidType, type SyntaxForm } from "../../dist/syntax/forms.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseModule } from "../../dist/syntax/declarations.js";
import { reportsFor, syntaxFor, unitOf } from "../fixtures/unit.ts";

test("parses two functions with spans and roles", () => {
    const source = "function helper(): void {}\nexport function main(): void {}";
    const unit = unitOf(source);
    const reports = reportsFor(unit);
    const parsedFile = parseModule(unit, reports);
    if (parsedFile === null) assert.fail("module did not parse");
    const tree = syntaxFor(parsedFile);
    assert.equal(tree.file(0).parsed.complete(), true);
    assert.equal(reports.errorCount(), 0);
    assert.equal(tree.count(), 9);
    const root = tree.file(0).root();
    assert.equal(tree.kind(root), formModule);
    assert.deepEqual([tree.span(root).start(), tree.span(root).end()], [0, 58]);
    assert.equal(tree.childCount(root), 2);
    const helper = tree.child(root, 0);
    const main = tree.child(root, 1);
    assert.equal(helper.index(), 1);
    assert.equal(main.index(), 5);
    assert.equal(tree.kind(helper), formFunction);
    assert.equal(tree.kind(main), formFunction);
    assert.deepEqual([tree.span(helper).start(), tree.span(helper).end()], [0, 26]);
    assert.deepEqual([tree.span(main).start(), tree.span(main).end()], [27, 58]);
    const helperName = tree.child(helper, 0);
    const helperResult = tree.child(helper, 1);
    const helperBlock = tree.child(helper, 2);
    const mainName = tree.child(main, 0);
    const mainResult = tree.child(main, 1);
    const mainBlock = tree.child(main, 2);
    const checkNode = (node: typeof helperName, kind: SyntaxForm, position: number, start: number, end: number): void => {
        assert.equal(tree.kind(node), kind);
        assert.equal(node.index(), position);
        assert.equal(tree.childCount(node), 0);
        assert.deepEqual([tree.span(node).start(), tree.span(node).end()], [start, end]);
    };
    checkNode(helperName, formBindingName, 2, 9, 15);
    checkNode(helperResult, formVoidType, 3, 19, 23);
    checkNode(helperBlock, formBlock, 4, 24, 26);
    checkNode(mainName, formBindingName, 6, 43, 47);
    checkNode(mainResult, formVoidType, 7, 51, 55);
    checkNode(mainBlock, formBlock, 8, 56, 58);
    assert.throws(() => tree.spelling(helper), /Expected name/);
    assert.throws(() => tree.spelling(main), /Expected name/);
    assert.equal(tree.spelling(helperName), "helper");
    assert.equal(tree.spelling(mainName), "main");
    assert.equal(tree.isExported(helper), false);
    assert.equal(tree.isExported(main), true);
    const helperId = tree.file(0).findName("helper");
    if (helperId === null) assert.fail("helper lookup");
    assert.equal(helperId.index(), 0);
    const mainId = tree.file(0).findName("main");
    if (mainId === null) assert.fail("main lookup");
    assert.notEqual(mainId.index(), helperId.index());
    assert.equal(mainId.index(), tree.nameId(mainName).index());
    assert.equal(tree.file(0).findName("missing"), null);
    assert.throws(() => tree.child(root, 2));
    assert.throws(() => tree.child(helperName, 0));
    assert.throws(() => tree.isExported(root));
    assert.throws(() => tree.nameId(helperBlock));
});

test("grows lookup tables for many functions", () => {
    const lines: string[] = [];
    for (let ordinal = 0; ordinal < 4096; ordinal += 1) {
        lines.push(`function f${ordinal}(): void {}`);
    }
    lines.push("export function main(): void {}");
    const source = lines.join("\n");
    const unit = unitOf(source);
    const reports = reportsFor(unit);
    const parsedFile = parseModule(unit, reports);
    if (parsedFile === null) assert.fail("large module did not parse");
    const tree = syntaxFor(parsedFile);
    assert.equal(tree.file(0).parsed.complete(), true);
    assert.equal(reports.errorCount(), 0);
    assert.equal(tree.count(), 16389);
    const root = tree.file(0).root();
    assert.equal(tree.childCount(root), 4097);
    assert.equal(tree.isExported(tree.child(root, 4096)), true);
    const targets: Array<[typeof root, string]> = [[tree.child(root, 0), "f0"], [tree.child(root, 2048), "f2048"], [tree.child(root, 4095), "f4095"], [tree.child(root, 4096), "main"]];
    for (const [node, name] of targets) {
        const binding = tree.child(node, 0);
        assert.equal(tree.spelling(binding), name);
        const id = tree.file(0).findName(name);
        if (id === null) assert.fail(name);
        assert.equal(id.index(), tree.nameId(binding).index());
    }
});
