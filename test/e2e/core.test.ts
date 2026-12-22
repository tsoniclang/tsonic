import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, type CheckedProgram, type CoreRef, Invalid, ModuleKey, ModuleMapping,
    type NodeRef, type NumericKind, ProjectLimits, ProjectRoot, Rejected, SourceInput, SourceProject } from "../reader/client.mjs";
import { evaluation, check, generous, good, root, source } from "../fixtures/consumer.ts";

const domains: [string, NumericKind][] = [
    ["int8", "Int8"], ["uint8", "UInt8"], ["int16", "Int16"], ["uint16", "UInt16"],
    ["int32", "Int32"], ["uint32", "UInt32"], ["int64", "Int64"], ["uint64", "UInt64"],
    ["float32", "Float32"], ["float64", "Float64"],
];

function explicit(input: string) {
    return checkSource(new SourceProject(ProjectRoot.application(root()), [source(input + good)], [], generous, false));
}

function observe(program: CheckedProgram) {
    const entry = program.entry(program.entries().at(0)).value();
    const unit = program.source(program.root().module()).value();
    const children = (node: NodeRef) => unit.node(node).value().children();
    const use = (node: NodeRef) => program.use(node, entry.context()).value();
    const returned = children(entry.body()).at(0);
    const expression = use(children(returned).at(0));
    const parameter = children(entry.functionNode()).at(1);
    return { entry, expression, children, unit, use, input: use(children(parameter).at(1)) };
}

test("every scalar type and conversion share their canonical role through aliases, never a fake executable body", () => {
    for (const [name, domain] of domains) {
        const text = 'import { ' + name + ' as Word } from "tsonic/core";' +
            "function convert(input:" + name + "): Word {return (Word)(input);}" + good;
        const result = check(text);
        assert.equal(result.kind(), Accepted, text);
        const program = result.program();
        const { entry, expression, input, children, unit, use } = observe(program);
        const role = input.core();
        assert.ok(role);
        const declaration = program.core(role).value();
        assert.deepEqual([declaration.name(), declaration.domain()], [name, domain]);
        assert.equal(program.modules().count(), 1);
        assert.equal(program.entries().count(), 2);
        const edge = program.link(children(children(unit.root()).at(0)).at(0)).value();
        assert.equal(edge.standardModule(), "Core");
        assert.throws(() => edge.source());
        assert.equal(edge.typeCore()?.same(role), true);
        assert.equal(edge.valueCore()?.same(role), true);
        assert.equal(edge.typeDeclaration(), null);
        assert.equal(edge.valueCount(), 0);
        assert.equal(entry.resultType().same(input.type()), true);
        assert.equal(program.type(input.type()).value().kind(), domain);
        assert.equal(program.type(expression.type()).value().kind(), domain);
        assert.equal(expression.kind(), "Convert");
        assert.equal(expression.core()?.same(role), true);
        assert.equal(expression.argumentAccess(0), "ReadArgument");
        assert.equal(use(expression.argumentAt(0)).kind(), "ParameterRead");
        assert.equal(program.type(expression.callableType()).value().parameterType(0).same(input.type()), true);
        const target = use(children(expression.callee()).at(0));
        assert.equal(target.kind(), "ConversionTarget");
        assert.equal(target.core()?.same(role), true);
        assert.throws(() => input.declaration());
        assert.throws(() => expression.entry());
        assert.throws(() => expression.declaration());
        assert.throws(() => target.entry());
        assert.equal(check(text).program().core(role).issue().code(), "REF02");
    }
});

test("all numeric domains are distinct and copies, equality, generic aliases and conversions preserve the actual domain", () => {
    const received: CoreRef[] = [];
    const bodies = domains.map(([type], index) =>
        "function pass" + index + "(value: " + type + "): " + type + " {return value;}");
    const project = check(bodies.join("") + good).program();
    const unit = project.source(project.root().module()).value();
    for (const [position, [, domain]] of domains.entries()) {
        const entry = project.entry(project.entries().at(position)).value();
        const definition = unit.node(entry.functionNode()).value();
        const result = project.use(definition.children().at(2), entry.context()).value();
        const role = result.core();
        assert.ok(role);
        assert.equal(received.some(other => other.same(role)), false);
        received.push(role);
        assert.equal(project.type(entry.resultType()).value().kind(), domain);
        const statement = unit.node(entry.body()).value().children().at(0);
        const value = unit.node(statement).value().children().at(0);
        assert.equal(project.use(value, entry.context()).value().kind(), "ParameterCopy");
    }
    for (const [name, from] of domains) {
        for (const [other, to] of domains) {
            const code = "type Id<T> = T; function convert(value:Id<" + name + ">):" + other + " {return ";
            const converted = observe(check(code + other + "(value);}" + good).program());
            assert.equal(converted.expression.kind(), "Convert");
            const rule = from === to ? "Preserve"
                : name.startsWith("float") ? (other.startsWith("float") ? "RoundFloat" : "TruncateOrFault")
                : other.startsWith("float") ? "RoundInteger" : "IntegerModulo";
            assert.equal(converted.expression.conversionRule(), rule);
            const implicit = check(code + "value;}" + good);
            assert.equal(implicit.kind(), from === to ? Accepted : Rejected);
            if (from !== to) assert.equal(implicit.diagnostics().at(0).code(), "BODY02");
            const comparison = check("function cmp(first:" + name + ",second:" + other +
                "):boolean {return first === second;}" + good);
            assert.equal(comparison.kind(), from === to ? Accepted : Rejected);
        }
    }
});

test("prelude off, escaped re-export and explicit local alias reach one intrinsic without enabling other vocabulary", () => {
    const peer = new ModuleKey("app", "bridge");
    const inputs = [
        source('import { count as Size } from "./bridge.js"; import type { uint32 } from "tsonic/core";' +
            "function convert(input:uint32): Size {return Size(input);}" + good),
        new SourceInput(peer, "bridge.ts", "bridge.ts",
            new TextEncoder().encode('export { u\\u0069nt32 as count } from "tsonic/core";')),
    ];
    const outcome = checkSource(new SourceProject(ProjectRoot.application(root()), inputs, [], generous, false));
    assert.equal(outcome.kind(), Accepted);
    const program = outcome.program();
    const { input, expression, children, unit } = observe(program);
    const link = program.link(children(children(unit.root()).at(0)).at(0)).value();
    const other = program.source(link.source()).value();
    assert.equal(other.key().compare(peer), 0);
    const core = program.link(other.node(other.node(other.root()).value().children().at(0)).value().children().at(0)).value();
    const declaration = core.typeCore();
    assert.ok(declaration);
    assert.equal(link.standardModule(), null);
    assert.equal(core.standardModule(), "Core");
    assert.equal(input.core()?.same(declaration), true);
    assert.equal(expression.core()?.same(declaration), true);
    assert.equal(link.valueCore()?.same(declaration), true);
    assert.equal(explicit("type Missing = uint32;").diagnostics().at(0).code(), "BIND02");
    assert.equal(explicit("function f():void {uint32(true);}").diagnostics().at(0).code(), "BIND04");
    assert.equal(explicit('import { nope } from "tsonic/core";').diagnostics().at(0).code(), "LINK03");
    const typeOnly = 'import type { int32 } from "tsonic/core"; function use(v:int32):int32 {return int32(v);}';
    for (const result of [explicit(typeOnly), check(typeOnly + good)]) {
        assert.equal(result.diagnostics().count(), 1);
        assert.equal(result.diagnostics().at(0).code(), "LINK06");
    }
});

test("ordinary source definitions cannot grant compiler privileges and a package cannot elect itself core", () => {
    const local = "type int32 = string; function int32(v:string):string {return v;}";
    const probe = "function probe(v:int32):int32 {return int32(v);}";
    const program = check(probe + local + good).program();
    const data = observe(program);
    assert.equal(data.input.core(), null);
    assert.equal(data.expression.core(), null);
    assert.equal(data.expression.kind(), "SourceCall");
    assert.throws(() => data.expression.conversionRule());
    assert.equal(program.type(data.expression.type()).value().kind(), "String");
    assert.equal(data.expression.entry().same(program.entries().at(1)), true);
    const foreign = new ModuleKey("tsonic", "core");
    const outside = source("export type int32 = string; export function int32(v:string):string {return v;}", foreign);
    const inventory = [source('import { int32 } from "foreign";' + probe + good), outside];
    const checked = checkSource(new SourceProject(ProjectRoot.application(root()), inventory,
        [new ModuleMapping("app", "foreign", foreign)], generous)).program();
    assert.equal(observe(checked).expression.kind(), "SourceCall");
    assert.equal(observe(checked).input.core(), null);
    const forged = checkSource(new SourceProject(ProjectRoot.application(root()), inventory,
        [new ModuleMapping("app", "tsonic/core", foreign)], generous));
    assert.equal(forged.kind(), Invalid);
    assert.equal(forged.inputIssues().at(0).code(), "IN08");
});

test("only canonical numeric operations permit explicit conversion", () => {
    for (const [text, code] of [
        ["function f(x:string):int32 {return int32(x);}", "CALL03"],
        ["function f(x:boolean):float64 {return float64(x);}", "CALL03"],
        ["function f(x:int32):uint32 {return uint32(x, x);}", "CALL02"],
        ["function f(x:int32):uint32 {return uint32();}", "CALL02"],
        ["function f(x:boolean):void {int32;}", "BODY05"],
        ["function f<T>(x:T):int32 {return int32(x);}", "CALL03"],
        ["function f(int32:boolean):void {int32();}", "CALL01"],
        ["type Wrong = int32<boolean>;", "SIG04"],
        ["type Upper = Int32;", "BIND02"],
    ]) {
        const outcome = check(text + good);
        assert.equal(outcome.kind(), Rejected, text);
        assert.equal(outcome.diagnostics().at(0).code(), code, text);
    }
});

test("prelude shadowing is per namespace and an imported type cannot be silently rebound as a conversion", () => {
    const names = "function use(arg:int32):boolean {return int32(arg);}" +
        "function int32(arg:int32):boolean {return true;}";
    const { input, expression } = observe(check(names + good).program());
    assert.ok(input.core());
    assert.equal(expression.kind(), "SourceCall");
    assert.equal(expression.core(), null);
    const broken = 'import { fake as uint32 } from "tsonic/core";function f(v:uint32):void {uint32(v);}';
    const outcome = check(broken + good);
    assert.equal(outcome.kind(), Rejected);
    assert.equal(outcome.diagnostics().count(), 1);
    assert.equal(outcome.diagnostics().at(0).code(), "LINK03");
    const converted = explicit('import { uint32 as U, int32 as I } from "tsonic/core"; ' +
        "function pass(value: U): I {return I(value);}");
    assert.equal(converted.kind(), Accepted);
    const declaration = observe(converted.program());
    const target = declaration.expression.core();
    assert.ok(target);
    assert.equal(declaration.input.core()?.same(target), false);
});

test("the canonical path consumes ordinary resolution and conversion work even with the prelude off", () => {
    const text = 'import { int32 as I } from "tsonic/core"; function pass(value:I):I { return I(value); }' + good;
    const run = (work: number) => checkSource(new SourceProject(ProjectRoot.application(root()), [source(text)], [],
        new ProjectLimits(1, text.length, 100, 0, 4, work, 0xffff_ffff, evaluation), false));
    const program = run(1000).program();
    const nodes = program.source(program.root().module()).value().nodes().count();
    const exact = nodes * 4 + 3 + 4;
    assert.equal(run(exact).kind(), Accepted);
    const resolution = run(0).limit().site();
    assert.equal(resolution.operation(), "resolution");
    assert.equal(resolution.span()?.start(), text.indexOf('"'));
    const conversion = run(nodes * 3 + 1).limit().site();
    assert.equal(conversion.operation(), "candidate");
    assert.equal(conversion.span()?.start(), text.indexOf("I(value)"));
    assert.equal(run(exact - 1).limit().site().operation(), "publication");
});
