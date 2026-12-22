import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Invalid, Limited, ProjectLimits, Rejected, checkSource, ModuleKey, ProjectRoot, SourceInput, SourceProject,
    type Dimension, type Outcome } from "../reader/client.mjs";
import { evaluation, check, good, root, source, two, wrongResult } from "../fixtures/consumer.ts";

function stopped(outcome: Outcome, dimension: Dimension, ceiling: number, used: number, requested: number,
    operation: string, range: readonly number[] | null) {
    assert.equal(outcome.kind(), Limited);
    assert.throws(() => outcome.program(), /Expected left arm/);
    assert.throws(() => outcome.diagnostics(), /Expected left arm/);
    const limit = outcome.limit();
    assert.deepEqual([limit.kind(), limit.dimension(), limit.ceiling(), limit.used(), limit.requested()],
        ["budget", dimension, ceiling, used, requested]);
    assert.equal(outcome.limit() === limit, true);
    const site = limit.site();
    assert.equal(site.operation(), operation);
    if (operation === "inventory") assert.equal(site.key(), null);
    else assert.equal(site.key()?.compare(root()), 0);
    const span = site.span();
    assert.deepEqual(span === null ? null : [span.start(), span.end()], range);
}

test("exact module, source and node requirements; function storage is indivisible", () => {
    assert.equal(check(good, new ProjectLimits(1, 31, 5, 0, 128, 0xffff_ffff, 0xffff_ffff, evaluation)).kind(), Accepted);
    stopped(check(good, new ProjectLimits(0, 0, 0, 0, 128, 0xffff_ffff, 0xffff_ffff, evaluation)), "modules", 0, 0, 1, "inventory", null);
    for (let bytes = 0; bytes < 31; bytes++) {
        stopped(check(good, new ProjectLimits(1, bytes, 0, 0, 128, 0xffff_ffff, 0xffff_ffff, evaluation)), "bytes", bytes, 0, 31, "decode", null);
    }
    stopped(check(good, new ProjectLimits(1, 31, 0, 0, 128, 0xffff_ffff, 0xffff_ffff, evaluation)), "nodes", 0, 0, 1, "module", [0, 0]);
    for (let nodes = 1; nodes <= 4; nodes++) {
        stopped(check(good, new ProjectLimits(1, 31, nodes, 0, 128, 0xffff_ffff, 0xffff_ffff, evaluation)), "nodes", nodes, 1, 4, "function", [0, 31]);
    }
    for (let nodes = 5; nodes <= 8; nodes++) {
        stopped(check(two, new ProjectLimits(1, 58, nodes, 0, 128, 0xffff_ffff, 0xffff_ffff, evaluation)), "nodes", nodes, 5, 4, "function", [27, 58]);
    }
    assert.equal(check(two, new ProjectLimits(1, 58, 9, 0, 128, 0xffff_ffff, 0xffff_ffff, evaluation)).kind(), Accepted);
});

test("the first unpaid operation wins, before scanning trailing input or sorting diagnostics", () => {
    const trailing = good + " /*";
    stopped(check(trailing, new ProjectLimits(1, 34, 4, 0, 128, 0xffff_ffff, 0xffff_ffff, evaluation)), "nodes", 4, 1, 4, "function", [0, 31]);
    const issues = check(trailing, new ProjectLimits(1, 34, 5, 1, 128, 0xffff_ffff, 0xffff_ffff, evaluation)).diagnostics();
    assert.equal(issues.count(), 1);
    assert.equal(issues.at(0).code(), "SYN01");
    stopped(check(wrongResult, new ProjectLimits(1, 34, 5, 0, 128, 0xffff_ffff, 0xffff_ffff, evaluation)), "diagnostics", 0, 0, 1, "BODY01", [33, 34]);
    stopped(check(wrongResult, new ProjectLimits(1, 34, 5, 1, 128, 0xffff_ffff, 0xffff_ffff, evaluation)), "diagnostics", 1, 1, 1, "ENTRY02", [24, 31]);
    const rejected = check(wrongResult, new ProjectLimits(1, 34, 5, 2, 128, 0xffff_ffff, 0xffff_ffff, evaluation));
    assert.equal(rejected.kind(), Rejected);
    assert.deepEqual([rejected.diagnostics().at(0).code(), rejected.diagnostics().at(1).code()], ["ENTRY02", "BODY01"]);
});

test("decode charge is for the entire view before its contents, in sorted module order", () => {
    const row = new SourceInput(root(), "entry.ts", "src/entry.ts", Uint8Array.of(0xed, 0xa0, 0x80));
    for (const bytes of [0, 1, 2]) {
        const project = new SourceProject(ProjectRoot.application(root()), [row], [], new ProjectLimits(1, bytes, 0, 0, 128, 0xffff_ffff, 0xffff_ffff, evaluation));
        stopped(checkSource(project), "bytes", bytes, 0, 3, "decode", null);
    }
    const invalid = checkSource(new SourceProject(ProjectRoot.application(root()), [row], [], new ProjectLimits(1, 3, 0, 0, 128, 0xffff_ffff, 0xffff_ffff, evaluation)));
    assert.equal(invalid.kind(), Invalid);
    assert.equal(invalid.inputIssues().at(0).code(), "IN05");
    const other = source("bad!", new ModuleKey("a", "entry"));
    for (const inputs of [[source(two), other], [other, source(two)]]) {
        const checkWith = (bytes: number) => checkSource(new SourceProject(ProjectRoot.application(root()), inputs, [], new ProjectLimits(2, bytes, 9, 0, 128, 0xffff_ffff, 0xffff_ffff, evaluation)));
        for (let bytes = 4; bytes <= 61; bytes++) stopped(checkWith(bytes), "bytes", bytes, 4, 58, "decode", null);
        assert.equal(checkWith(62).kind(), Accepted);
    }
});

test("the executable instance ceiling counts definitions, not uses or generic templates", () => {
    const text = "function unused<T>():void{}function act():void{act();}export function main():void{act();act();}";
    const run = (instances: number) => check(text, new ProjectLimits(1, text.length, 100, 10, 50, 1000, instances, evaluation));
    for (const [index, name] of ["act", "main"].entries()) {
        const start = text.indexOf(name);
        stopped(run(index), "instances", index, index, 1, "specialization", [start, start + name.length]);
    }
    assert.equal(run(2).program().entries().count(), 2);
});
