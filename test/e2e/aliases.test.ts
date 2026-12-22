import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, Rejected } from "../reader/client.mjs";
import { evaluation, check, good } from "../fixtures/consumer.ts";

test("forward alias references retain each declaration without manufacturing executable entries", () => {
    const text = "export type Label = Text; function f(label: Label): Done {}"
        + "type Text = string\ntype Done = void; type main = boolean;" + good;
    const outcome = check(text);
    assert.equal(outcome.kind(), Accepted);
    const program = outcome.program();
    const source = program.source(program.root().module()).value();
    const definitions = source.node(source.root()).value().children();
    assert.equal(definitions.count(), 6);
    assert.equal(program.entries().count(), 2);
    const helper = program.entry(program.entries().at(0)).value();
    const main = program.entry(program.root().entry()).value();
    assert.equal(helper.name(), "f");
    assert.equal(main.name(), "main");
    assert.equal(helper.functionNode().same(definitions.at(1)), true);
    assert.equal(main.functionNode().same(definitions.at(5)), true);
    for (const position of [0, 2, 3, 4]) {
        const root = definitions.at(position);
        const context = program.contexts(root).value().at(0);
        const use = program.use(root, context).value();
        assert.equal(use.kind(), "TypeAlias");
        assert.equal(use.context().same(helper.context()), false);
        assert.equal(use.context().same(main.context()), false);
        assert.throws(() => use.entry());
        assert.equal(program.exits(main.scope(), context).issue().code(), "REF04");
        assert.equal(program.use(helper.functionNode(), context).issue().code(), "REF04");
        const declaration = program.declaration(use.declaration()).value();
        assert.equal(declaration.definition().same(root), true);
        assert.equal(declaration.declaredType().same(use.type()), true);
        assert.equal(declaration.exported(), position === 0);
        const binding = program.use(declaration.nameNode(), context).value();
        assert.equal(binding.declaration().same(use.declaration()), true);
    }
    const signature = program.type(helper.callableType()).value();
    const label = program.use(definitions.at(0), program.contexts(definitions.at(0)).value().at(0)).value();
    const textName = source.node(label.node()).value().children().at(1);
    const reference = program.use(textName, label.context()).value();
    assert.equal(reference.kind(), "TypeName");
    assert.equal(reference.declaration().same(label.declaration()), false);
    assert.equal(reference.type().same(label.type()), true);
    assert.equal(reference.type().same(signature.parameterType(0)), true);
    assert.equal(program.declaration(reference.declaration()).value().name(), "Text");
    assert.equal(program.type(label.type()).value().kind(), "String");
    const parameter = source.node(helper.functionNode()).value().children().at(1);
    const annotation = source.node(parameter).value().children().at(1);
    const parameterUse = program.use(annotation, helper.context()).value();
    assert.equal(parameterUse.declaration().same(label.declaration()), true);
    assert.equal(program.exits(helper.scope(), helper.context()).value().count(), 1);
    assert.equal(program.exits(main.scope(), main.context()).value().count(), 1);
});

test("an alias does not confer an intrinsic role, create a value or distinguish an overload", () => {
    const result = check("type int32 = boolean; function take(value: int32): void {}" + good);
    const program = result.program();
    const entry = program.entry(program.entries().at(0)).value();
    const signature = program.type(entry.callableType()).value();
    assert.equal(program.type(signature.parameterType(0)).value().kind(), "Boolean");
    const cases: [string, string, string][] = [
        ["export type main = () => void;", "ENTRY01", ""],
        ["function A(): void {}type B = A;" + good, "BIND02", "A"],
        ["type Flag = boolean; type Fl\\u0061g = string;" + good, "BIND01", "Fl\\u0061g"],
        ["type A = (B | C); type C = string; type B = A;" + good, "BIND03", "A"],
        ["type A = () => A;" + good, "BIND03", "A"],
        ["type Alias = void;function f(x: Alias):void {}" + good, "SIG01", "Alias"],
        ["type Flag = boolean;function f(x: Flag):void {}function f(y: boolean):void {}" + good, "BIND01", "f"],
        ["type boolean = string;" + good, "SYN05", "boolean"],
        ["type Bad = string " + good, "SYN03", "export"],
    ];
    for (const [text, code, token] of cases) {
        const outcome = check(text);
        assert.equal(outcome.kind(), Rejected, text);
        assert.equal(outcome.diagnostics().count(), 1, text);
        const issue = outcome.diagnostics().at(0);
        assert.equal(issue.code(), code, text);
        assert.equal(text.slice(issue.span().start(), issue.span().end()), token, text);
        if (code === "BIND03") assert.equal(issue.related().at(0).span().start(), 5);
    }
});

test("cycles, missing names and rejected bodies are independent and diagnostic limits stay terminal", () => {
    const text = "type A = B; type B = A; type C = Miss\\u0069ng; function f(): string {}" + good;
    const outcome = check(text);
    const diagnostics = outcome.diagnostics();
    assert.equal(diagnostics.count(), 3);
    assert.deepEqual([0, 1, 2].map(index => diagnostics.at(index).code()), ["BIND03", "BIND02", "BODY01"]);
    assert.equal(diagnostics.at(1).spelling(), "Missing");
    const stops = ["BIND02", "BIND03", "BODY01"];
    for (const [budget, cause] of stops.entries()) {
        const result = check(text, new ProjectLimits(1, text.length, 100, budget, 0, 0xffff_ffff, 0xffff_ffff, evaluation));
        assert.equal(result.kind(), Limited);
        assert.equal(result.limit().site().operation(), cause);
        assert.equal(result.limit().used(), budget);
        assert.throws(() => result.program());
    }
});

test("alias expansion finishes a long shared chain without recursive calls or reopening dependencies", () => {
    const count = 16_384;
    const aliases = [];
    for (let index = 0; index < count; index++) aliases.push("type T" + index + " = T" + (index + 1) + ";");
    const text = aliases.join("") + "type T" + count + " = boolean; type Left = T0; type Right = T0;" + good;
    const nodes = 3 * (count + 3) + 5;
    const exact = check(text, new ProjectLimits(1, text.length, nodes, 0, 0, 0xffff_ffff, 0xffff_ffff, evaluation));
    const program = exact.program();
    assert.equal(program.entries().count(), 1);
    const source = program.source(program.root().module()).value();
    assert.equal(source.nodes().count(), nodes);
    const first = source.nodes().at(1);
    const resolved = program.use(first, program.contexts(first).value().at(0)).value();
    assert.equal(program.type(resolved.type()).value().kind(), "Boolean");
    const cut = check("type A = string; /*", new ProjectLimits(1, 20, 3, 0, 0, 0xffff_ffff, 0xffff_ffff, evaluation)).limit();
    assert.deepEqual([cut.used(), cut.requested(), cut.site().operation()], [1, 3, "alias"]);
});
