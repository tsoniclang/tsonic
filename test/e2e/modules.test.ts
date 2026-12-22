import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, type CheckedProgram, type DeclarationRef, Invalid, Limited, ModuleKey, ModuleMapping,
    ProjectLimits, ProjectRoot, Rejected, SourceInput, SourceProject, type SourceUnit } from "../reader/client.mjs";
import { evaluation, generous, good } from "../fixtures/consumer.ts";

const encoder = new TextEncoder();
const entry = new ModuleKey("app", "index");
const point = new ModuleKey("app", "point");

function unit(key: ModuleKey, text: string, path = key.module() + ".ts") {
    return new SourceInput(key, path, key.packageInstance() + "/" + path, encoder.encode(text));
}

function build(rows: SourceInput[], routes: ModuleMapping[] = [], limits = generous) {
    return checkSource(new SourceProject(ProjectRoot.application(entry), rows, routes, limits));
}

function item(source: SourceUnit, position: number) {
    const root = source.node(source.root()).value();
    return source.node(root.children().at(position)).value();
}

function connected(program: CheckedProgram, source: SourceUnit, position: number, slot: number) {
    return program.link(item(source, position).children().at(slot)).value();
}

test("aliases, re-exports and two normalized paths retain one original type and callable", () => {
    const inputs = [
        unit(entry, [
            'import { type Shape as Answer, run } from "./public.js";',
            'import { evaluate as local } from "./geometry/../point.js";',
            'export function get(): () => Answer { return run; }',
            'import { type Value } from "./po\\u0069nt.js"',
            'function again(): () => Value { return local; }', good,
        ].join("\n")),
        unit(new ModuleKey("app", "public"), 'export { type Value as Shape, evaluate as run } from "./point.js";'),
        unit(point, "export type Value = boolean; export function evaluate(): Value { return true; }"),
        unit(new ModuleKey("app", "unused"), "not in the source closure"),
    ];
    for (const rows of [inputs, inputs.slice().reverse()]) {
        const result = build(rows);
        assert.equal(result.kind(), Accepted);
        const program = result.program();
        const source = program.source(program.root().module()).value();
        assert.equal(program.modules().count(), 3);
        assert.equal(program.entries().count(), 4);
        assert.equal(item(source, 0).kind(), "Import");
        const indirect = connected(program, source, 0, 0);
        const direct = connected(program, source, 3, 0);
        assert.equal(indirect.source().same(direct.source()), false);
        assert.equal(indirect.valueCount(), 0);
        assert.throws(() => indirect.valueAt(0), RangeError);
        const type = direct.typeDeclaration();
        const value = connected(program, source, 1, 0).valueAt(0);
        if (type === null) assert.fail("missing direct declaration");
        assert.equal(indirect.typeDeclaration()?.same(type), true);
        assert.equal(connected(program, source, 0, 1).valueAt(0).same(value), true);
        assert.equal(program.declaration(type).value().module().same(direct.source()), true);
        assert.equal(program.declaration(value).value().module().same(direct.source()), true);
        assert.equal(program.declaration(value).value().name(), "evaluate");
        assert.throws(() => connected(program, source, 0, 1).valueAt(1), RangeError);
        const getter = program.entry(program.entries().at(0)).value();
        const statement = source.node(source.node(getter.body()).value().children().at(0)).value();
        const target = program.use(statement.children().at(0), getter.context()).value();
        assert.equal(target.kind(), "FunctionValue");
        assert.equal(target.declaration().same(value), true);
        assert.equal(target.entry().same(program.entries().at(3)), true);
        assert.equal(program.link(getter.body()).issue().code(), "REF04");
        const other = build(inputs).program();
        const foreign = other.source(other.root().module()).value();
        assert.equal(program.link(item(foreign, 0).children().at(0)).issue().code(), "REF02");
    }
});

test("the selected module and forwarded main body remain distinct", () => {
    const body = new ModuleKey("app", "earlier");
    const result = build([unit(body, "function start(): void {} export { start as launch };"),
        unit(entry, 'export {launch as main} from "./earlier.js";')]);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const root = program.root();
    assert.equal(root.module().same(program.modules().at(1)), true);
    const selected = program.entry(root.entry()).value();
    assert.equal(selected.name(), "start");
    assert.equal(program.declaration(selected.declaration()).value().module().same(program.modules().at(0)), true);
    const main = program.source(root.module()).value();
    assert.equal(connected(program, main, 0, 0).valueAt(0).same(selected.declaration()), true);
    assert.equal(main.node(selected.body()).issue().code(), "REF04");
    assert.equal(build([unit(body, good), unit(entry, 'import {main} from "./earlier.js";')])
        .diagnostics().at(0).code(), "ENTRY01");
});

test("the same package spelling in two instances selects different definitions", () => {
    const second = new ModuleKey("plugin", "plugin");
    const local = new ModuleKey("data@1", "shared");
    const foreign = new ModuleKey("data@2", "shared");
    const rows = [unit(entry, 'import { Item } from "data"; import { type Value } from "plugin"; ' +
        "function convert(input: Item): Value { return true; } " + good),
        unit(second, 'export type { Item as Value } from "data";'),
        unit(local, "export type Item = string;"), unit(foreign, "export type Item = boolean;")];
    const packageLinks = [new ModuleMapping("app", "plugin", second),
        new ModuleMapping("plugin", "data", foreign), new ModuleMapping("app", "data", local)];
    for (const links of [packageLinks, packageLinks.slice().reverse()]) {
        const result = build(rows, links);
        assert.equal(result.kind(), Accepted);
        const program = result.program();
        const source = program.source(program.root().module()).value();
        const left = connected(program, source, 0, 0).typeDeclaration();
        const right = connected(program, source, 1, 0).typeDeclaration();
        if (left === null || right === null) assert.fail("expected both aliases");
        assert.equal(left.same(right), false);
        const keys: [DeclarationRef, ModuleKey][] = [[left, local], [right, foreign]];
        for (const [declaration, key] of keys) {
            const defining = program.declaration(declaration).value();
            assert.equal(program.source(defining.module()).value().key().compare(key), 0);
        }
    }
});

test("a declaration cycle has heads before bodies and does not require executing a module", () => {
    const rows = [unit(entry, 'import { type Flag } from "./point.js"; export type Native = boolean; ' +
        'export function read(): Flag { return true; } ' + good),
        unit(point, 'import type { Native } from "./index.js"; export type Flag = Native;')];
    assert.equal(build(rows).kind(), Accepted);
    const invalid = build([unit(entry, 'import { Flag } from "./point.js"; export type Native = Flag; ' + good), rows[1] ?? assert.fail()]);
    assert.equal(invalid.kind(), Rejected);
    assert.equal(invalid.diagnostics().count(), 1);
    assert.equal(invalid.diagnostics().at(0).code(), "BIND03");
    assert.equal(invalid.diagnostics().at(0).key().compare(point), 0);
    assert.equal(invalid.diagnostics().at(0).related().at(0).key().compare(entry), 0);
});

test("missing, concealed, type-only and circular exports reject once at the actual source", () => {
    const cases: [string, string, string][] = [
        ['import {value} from "./point.js";', "function value(): void {}", "LINK03"],
        ['import {value} from "./point.js";', "", "LINK03"],
        ['export {value} from "./point.js";', 'export {value} from "./index.js";', "LINK04"],
        ['import type {value} from "./point.js";', "export function value(): void {}", "LINK05"],
        ['import type {Flag} from "./point.js"; function f(): boolean { return Flag; }',
            "export type Flag = boolean; export function Flag(): void {}", "LINK06"],
        ['import {bad} from "./point.js"; function again(): boolean { return bad; }', "", "LINK03"],
        ['import {A} from "./point.js";', "export type A = string; function bad(): boolean {}", "BODY01"],
        ['import {A} from "./point.js"; type A = boolean;', "export type A = string;", "BIND01"],
        ['import {A} from "./point.js";', "export type A = string; export {A};", "BIND01"],
    ];
    for (const [prefix, dependency, code] of cases) {
        const result = build([unit(entry, prefix + " " + good), unit(point, dependency)]);
        assert.equal(result.kind(), Rejected, prefix);
        assert.equal(result.diagnostics().count(), 1, prefix);
        assert.equal(result.diagnostics().at(0).code(), code, prefix);
    }
    const hidden = build([unit(entry, 'import { hidden } from "./point.js"; ' + good),
        unit(point, "// 😃\r\nfunction hidden(): void {}")]).diagnostics().at(0);
    assert.equal(hidden.diagnosticPath(), "app/index.ts");
    const declaration = hidden.related().at(0);
    assert.equal(declaration.diagnosticPath(), "app/point.ts");
    assert.deepEqual([declaration.line(), declaration.column()], [1, 9]);
});

test("only the logical package inventory can satisfy a specifier", () => {
    const other = new ModuleKey("app", "peer");
    const specifiers = ["../point.js", "./../index.js", "./point.ts", "/point.js", "absent"];
    for (const text of specifiers) {
        const entryText = 'import { evaluate } from "' + text + '"; ' + good;
        const result = build([unit(entry, entryText), unit(point, "export function evaluate(): void {}")]);
        assert.equal(result.kind(), Rejected);
        const diagnostic = result.diagnostics().at(0);
        assert.equal(diagnostic.code(), "LINK01");
        assert.equal(diagnostic.spelling(), text);
        assert.equal(diagnostic.span().start(), entryText.indexOf('"'));
    }
    const named = new ModuleMapping("app", "lib", point);
    const peer = new ModuleMapping("app", "lib", other);
    const rows = [unit(entry, 'import { x } from "lib"; ' + good), unit(point, ""), unit(other, "")];
    assert.equal(build(rows, [named, peer]).diagnostics().at(0).code(), "LINK02");
    const duplicate = [unit(entry, 'import { x } from "./point.js"; ' + good),
        unit(point, ""), unit(other, "", "point.ts")];
    assert.equal(build(duplicate).diagnostics().at(0).code(), "LINK02");
    for (const mappings of [[named, named], [new ModuleMapping("absent", "lib", point)],
        [new ModuleMapping("app", "./point.js", point)], [new ModuleMapping("app", "lib", new ModuleKey("app", "none"))]]) {
        const outcome = build(rows, mappings);
        assert.equal(outcome.kind(), Invalid);
        assert.equal(outcome.inputIssues().at(0).code(), "IN08");
    }
});

test("all work and node denial prefixes report the actual owner and never publish any program", () => {
    const rows = [unit(entry, 'import { Flag } from "types"; export function yes(): Flag { return true; } ' + good),
        unit(point, "export type Flag = boolean;")];
    const mappings = [new ModuleMapping("app", "types", point)];
    const run = (nodes: number, work: number) => build(rows, mappings, new ProjectLimits(2, 1000, nodes, 1, 16, work, 0xffff_ffff, evaluation));
    const program = run(100, 1000).program();
    const total = program.source(program.modules().at(0)).value().nodes().count()
        + program.source(program.modules().at(1)).value().nodes().count();
    const exact = total * 4 + 3 + 4;
    assert.equal(run(total, exact).kind(), Accepted);
    for (let budget = 0; budget < total; budget += 1) {
        const result = run(budget, exact);
        assert.equal(result.kind(), Limited);
        assert.equal(result.limit().dimension(), "nodes");
        assert.throws(() => result.program());
    }
    for (let budget = 0; budget < exact; budget += 1) {
        const result = run(total, budget);
        assert.equal(result.kind(), Limited);
        assert.equal(result.limit().dimension(), "work");
        assert.throws(() => result.program());
        if (budget === 0) assert.equal(result.limit().site().operation(), "inventory");
        if (budget === 1) assert.equal(result.limit().site().operation(), "resolution");
    }
});

test("export lookup never drops a visible overload or exposes a private competitor across a forward", () => {
    const publicBody = "export function pick(): boolean { return true; }";
    const privateBody = "function pick(text: string): string { return text; }";
    const barrel = new ModuleKey("app", "barrel");
    for (const declarations of [publicBody + privateBody, privateBody + publicBody]) {
        const result = build([unit(entry, 'import { pick } from "./barrel.js"; ' +
            "function select(): () => boolean { return pick; } " + good),
            unit(barrel, 'export { pick } from "./point.js";'), unit(point, declarations)]);
        assert.equal(result.kind(), Accepted);
        const program = result.program();
        const source = program.source(program.root().module()).value();
        const link = connected(program, source, 0, 0);
        const target = link.valueAt(0);
        assert.equal(link.valueCount(), 1);
        assert.equal(program.declaration(target).value().exported(), true);
    }
});

test("type-only, combined, and local forwarding preserve exact independent namespaces", () => {
    const exports = "type Flag = boolean; function Flag(): boolean { return true; } " +
        "function Flag(value: string): string { return value; } export { Flag };";
    const entryText = 'import { Flag, type Flag as JustType } from "./point.js"; ' +
        'function checked(value: JustType): Flag { return value; } ' + good;
    const program = build([unit(entry, entryText), unit(point, exports)]).program();
    const source = program.source(program.root().module()).value();
    const both = connected(program, source, 0, 0);
    const alias = connected(program, source, 0, 1);
    const type = alias.typeDeclaration();
    assert.ok(type !== null);
    assert.equal(both.typeDeclaration()?.same(type), true);
    assert.equal(both.valueCount(), 2);
    assert.equal(alias.valueCount(), 0);
    assert.throws(() => alias.valueAt(0), RangeError);
    assert.throws(() => both.valueAt(2), RangeError);
    assert.equal(both.valueAt(0).same(both.valueAt(1)), false);
    assert.equal("binding" in both, false);
});

test("thousands of forwarding modules resolve without recursion or a spurious entry failure", () => {
    const count = 4096;
    const chain: SourceInput[] = [];
    for (let index = 0; index < count; index += 1) {
        const key = index === 0 ? entry : new ModuleKey("app", String(index));
        chain.push(unit(key, 'export { main } from "./' + (index + 1) + '.js";'));
    }
    const last = new ModuleKey("app", String(count));
    const accepted = build([...chain, unit(last, good)]);
    assert.equal(accepted.kind(), Accepted);
    assert.equal(accepted.program().modules().count(), count + 1);
    const rejected = build([...chain, unit(last, 'export { main } from "./index.js";')].reverse());
    assert.equal(rejected.kind(), Rejected);
    assert.equal(rejected.diagnostics().count(), 1);
    assert.equal(rejected.diagnostics().at(0).code(), "LINK04");
});
