import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, Invalid, Limited, ModuleKey, ProjectLimits, ProjectRoot,
    Rejected, SourceInput, SourceProject } from "../reader/client.mjs";
import { evaluation, generous, good, source } from "../fixtures/consumer.ts";

const first = new ModuleKey("alpha", "common");
const second = new ModuleKey("beta", "common");
const empty = new ModuleKey("alpha", "empty");
const outside = new ModuleKey("alpha", "between");

function library(keys: ModuleKey[], rows: SourceInput[], limits = generous) {
    return checkSource(new SourceProject(ProjectRoot.library(keys), rows, [], limits));
}

test("the root order is not declaration order, an entry call or the available inventory", () => {
    const rows = [source("export function main(): string { return 'ok'; }", second), source("", empty),
        source("not syntax", outside), source("export function main(): boolean { return true; }", first)];
    for (const inputs of [rows, rows.slice().reverse()]) {
        const keys = [new ModuleKey("beta", "common"), first, empty];
        const checked = library(keys, inputs);
        assert.equal(checked.kind(), Accepted);
        keys.length = 0;
        const program = checked.program();
        const root = program.root();
        assert.equal(root.kind(), "Library");
        assert.equal(root.libraryCount(), 3);
        assert.throws(() => root.entry());
        assert.throws(() => root.module());
        assert.throws(() => root.libraryModule(3), RangeError);
        assert.equal(program.modules().count(), 3);
        assert.equal(program.entries().count(), 2);
        const order: [number, number, ModuleKey][] = [[0, 1, first], [1, 2, empty], [2, 0, second]];
        for (const [canonical, requested, key] of order) {
            const module = program.modules().at(canonical);
            assert.equal(root.libraryModule(requested).same(module), true);
            const unit = program.source(module).value();
            assert.equal(unit.key().compare(key), 0);
            assert.equal(unit.root().same(unit.nodes().at(0)), true);
            assert.equal(program.contexts(unit.root()).value().count(), 0);
            for (let position = 0; position < unit.nodes().count(); position += 1) {
                const node = unit.node(unit.nodes().at(position)).value();
                assert.equal(node.span().key().compare(key), 0);
                assert.equal(node.span().end() <= unit.text().length, true);
                for (let slot = 0; slot < node.children().count(); slot += 1) {
                    assert.equal(unit.node(node.children().at(slot)).ok(), true);
                }
            }
        }
        const left = program.entry(program.entries().at(0)).value();
        const right = program.entry(program.entries().at(1)).value();
        assert.equal(program.type(left.resultType()).value().kind(), "Boolean");
        assert.equal(program.type(right.resultType()).value().kind(), "String");
        assert.equal(left.declaration().same(right.declaration()), false);
        assert.equal(program.declaration(right.declaration()).value().module().same(root.libraryModule(0)), true);
        assert.equal(program.source(root.libraryModule(1)).value().node(right.body()).issue().code(), "REF04");
        assert.equal(program.use(left.body(), right.context()).issue().code(), "REF04");
        assert.equal(program.exits(right.scope(), left.context()).issue().code(), "REF04");
        assert.equal(program.exits(right.scope(), right.context()).value().count(), 1);
    }
});

test("one forest canonicalizes types but keeps template, alias and function ownership local", () => {
    const text = "type Box<T> = T; export function same(value: Box<boolean>): boolean { return value; }";
    const checked = library([second, first], [source(text, first), source(text, second)]);
    assert.equal(checked.kind(), Accepted);
    const program = checked.program();
    const left = program.entry(program.entries().at(0)).value();
    const right = program.entry(program.entries().at(1)).value();
    assert.equal(left.callableType().same(right.callableType()), true);
    assert.equal(left.declaration().same(right.declaration()), false);
    const foreign = library([first, second], [source(text, second), source(text, first)]).program();
    assert.equal(program.source(foreign.modules().at(0)).issue().code(), "REF02");
    for (let position = 0; position < 2; position += 1) {
        const module = program.modules().at(position);
        const unit = program.source(module).value();
        const alias = unit.node(unit.root()).value().children().at(0);
        const declaration = program.use(alias, program.contexts(alias).value().at(0)).value().declaration();
        const type = program.type(program.declaration(declaration).value().declaredType()).value();
        assert.equal(type.variableOwner().same(declaration), true);
        assert.equal(unit.node(foreign.entry(foreign.entries().at(position)).value().body()).issue().code(), "REF02");
    }
});

test("every selected body is checked; identical paths do not leak bindings or line indices", () => {
    const left = "// 😀\r\ntype Answer = boolean; function helper(): Answer {}";
    const right = "function broken(): Answer {} function other(): boolean { return helper; }";
    for (const keys of [[first, second], [second, first]]) {
        const outcome = library(keys, [source(right, second), source(left, first)]);
        assert.equal(outcome.kind(), Rejected);
        const reports = outcome.diagnostics();
        assert.equal(reports.count(), 3);
        assert.equal(reports.at(0).key().compare(first), 0);
        assert.equal(reports.at(0).code(), "BODY01");
        assert.equal(reports.at(0).line(), 1);
        assert.equal(reports.at(0).related().at(0).line(), 1);
        assert.equal(reports.at(1).code(), "BIND02");
        assert.equal(reports.at(2).code(), "BIND04");
        assert.equal(reports.at(2).key().compare(second), 0);
        assert.equal(reports.at(2).line(), 0);
        assert.equal(reports.at(2).column(), right.indexOf("helper"));
    }
});

test("library identity validation precedes syntax, including empty and repeated roots", () => {
    const inputs = [source("invalid", first), source("", empty)];
    const errors: [ModuleKey[], string][] = [[[], "IN01"], [[second], "IN06"],
        [[first, new ModuleKey("alpha", "common")], "IN07"]];
    for (const [keys, code] of errors) {
        const outcome = library(keys, inputs);
        assert.equal(outcome.kind(), Invalid);
        assert.equal(outcome.inputIssues().at(0).code(), code);
        assert.equal(outcome.inputIssues().at(0).field(), "root");
    }
    assert.equal(library([empty], []).inputIssues().at(0).code(), "IN06");
    const program = library([empty], inputs).program();
    assert.equal(program.entries().count(), 0);
    assert.equal(program.modules().count(), 1);
    const application = checkSource(new SourceProject(ProjectRoot.application(first), [source(good, first)], [], generous));
    assert.equal(application.program().root().kind(), "Application");
    assert.throws(() => application.program().root().libraryCount());
});

test("a library shares one node, diagnostic and work account in canonical module order", () => {
    const inputs = [source(good, second), source(good, first)];
    const run = (nodes: number, work: number) =>
        library([second, first], inputs, new ProjectLimits(2, 62, nodes, 0, 128, work, 0xffff_ffff, evaluation));
    assert.equal(run(10, 42).kind(), Accepted);
    for (let nodes = 0; nodes < 10; nodes += 1) {
        const result = run(nodes, 42);
        assert.equal(result.kind(), Limited);
        assert.equal(result.limit().site().key()?.compare(nodes < 5 ? first : second), 0);
        assert.throws(() => result.program());
    }
    for (let work = 0; work < 42; work += 1) {
        const result = run(10, work);
        assert.equal(result.kind(), Limited);
        // Both modules share one two-type publication inventory at the first definition.
        const owner = work < 30 ? (work % 10 < 5 ? first : second) : work < 37 ? first : second;
        assert.equal(result.limit().site().key()?.compare(owner), 0);
        assert.equal(result.limit().site().span()?.start(), 0);
    }
    const wrong = "function f(): boolean {}";
    const result = library([first, second], [source(wrong, second), source(wrong, first)],
        new ProjectLimits(2, 100, 10, 1, 128, 40, 0xffff_ffff, evaluation));
    assert.equal(result.kind(), Limited);
    assert.equal(result.limit().site().key()?.compare(second), 0);
    assert.equal(result.limit().site().operation(), "BODY01");
    assert.throws(() => result.diagnostics());
});
