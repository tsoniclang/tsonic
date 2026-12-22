import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, Rejected, type CheckedProgram, type NodeRef } from "../reader/client.mjs";
import { evaluation, check, good } from "../fixtures/consumer.ts";

function use(program: CheckedProgram, node: NodeRef) {
    const context = program.contexts(node).value();
    assert.equal(context.count(), 1);
    return program.use(node, context.at(0)).value();
}

function checked(text: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const source = program.source(program.root().module()).value();
    const declarations = source.node(source.root()).value().children();
    const alias = (index: number) => use(program, declarations.at(index));
    assert.equal(program.entries().count(), 1);
    return { program, source, alias };
}

test("alias substitution respects lexical binders, slot order and nested generic closers", () => {
    const text = "type Use = Swap<string, boolean>; type Swap<T,U> = Arrow<U,T>; " +
        "type Arrow<T,U> = (arg: T) => U; type Again<T> = Arrow<T,Arrow<T,T>>;";
    const { program, source, alias } = checked(text);
    const swap = alias(1);
    const arrow = alias(2);
    const open = program.type(swap.type()).value();
    const ordinary = program.type(arrow.type()).value();
    const input = program.type(open.parameterType(0)).value();
    const result = program.type(open.resultType()).value();
    assert.equal(input.kind(), "Variable");
    assert.equal(input.variablePosition(), 1);
    assert.equal(result.variablePosition(), 0);
    assert.equal(input.variableOwner().same(swap.declaration()), true);
    assert.equal(result.variableOwner().same(arrow.declaration()), false);
    assert.equal(ordinary.resultType().same(open.parameterType(0)), false);
    const declaration = program.declaration(swap.declaration()).value();
    assert.equal(declaration.typeParameterCount(), 2);
    for (const position of [0, 1]) {
        const binder = use(program, declaration.typeParameter(position));
        assert.equal(binder.kind(), "TypeParameter");
        assert.equal(binder.declaration().same(swap.declaration()), true);
        const name = source.node(binder.node()).value().children().at(0);
        assert.equal(source.node(name).value().name(), position === 0 ? "T" : "U");
        assert.equal(use(program, name).type().same(binder.type()), true);
        assert.equal(program.type(binder.type()).value().variablePosition(), position);
    }
    assert.throws(() => declaration.typeParameter(2), RangeError);
    const instantiated = program.type(alias(0).type()).value();
    assert.equal(program.type(instantiated.parameterType(0)).value().kind(), "Boolean");
    assert.equal(program.type(instantiated.resultType()).value().kind(), "String");
    assert.throws(() => instantiated.variableOwner());
    const application = source.node(alias(3).node()).value().children().at(2);
    const args = source.node(application).value().children();
    const head = use(program, args.at(0));
    assert.equal(head.kind(), "TypeHead");
    assert.equal(head.declaration().same(arrow.declaration()), true);
    assert.throws(() => head.type());
    const inner = source.node(args.at(2)).value();
    const outer = source.node(application).value();
    assert.equal(inner.kind(), "TypeApplication");
    assert.equal(text.slice(inner.span().start(), inner.span().end()), "Arrow<T,T>");
    assert.equal(outer.span().end(), inner.span().end() + 1);
});

test("normalized substitution shares types, not variable identity or constructor identity", () => {
    const { program, alias } = checked(
        "type Optional<T> = T | undefined; type Reverse<T> = null | T; type Ignore<T> = string;" +
        "type A = Optional<Optional<string>>; type B = Reverse<string>;" +
        "type C = Ignore<boolean>; type D = Ignore<null>; type E = Optional<boolean>;"
    );
    assert.equal(alias(0).declaration().same(alias(1).declaration()), false);
    assert.equal(alias(0).type().same(alias(1).type()), false);
    assert.equal(alias(3).type().same(alias(4).type()), true);
    assert.equal(alias(5).type().same(alias(6).type()), true);
    assert.equal(alias(7).type().same(alias(3).type()), false);
    assert.equal(program.type(alias(3).type()).value().alternativeCount(), 2);
    const duplicated = check("type Id<T> = T; function f(x: Id<string>):void {}function f(y: string):void {}" + good);
    assert.equal(duplicated.diagnostics().at(0).code(), "BIND01");
});

test("invalid generic declarations and applications report the original operation, not a guessed type", () => {
    const cases: [string, string, string][] = [
        ["type Bad<T,T> = T;", "BIND01", "T"],
        ["type Bad<T> = T<boolean>;", "SIG04", "T"],
        ["type Text = string;type Bad = Text<boolean>;", "SIG04", "Text"],
        ["type Id<T> = T;type Bad = Id;", "SIG03", "Id"],
        ["type Id<T> = T;type Bad = Id<string,boolean>;", "SIG03", "Id<string,boolean>"],
        ["type Bad<T> = Bad<T>;", "BIND03", "Bad"],
        ["type Left<T> = Right<T>;type Right<T> = Left<T>;", "BIND03", "Left"],
        ["type Id<T> = T;type Bad = T;", "BIND02", "T"],
        ["type Id<T> = T;type Bad = Id<Missing>;", "BIND02", "Missing"],
        ["type Opt<T> = T | null;type Bad = Opt<void>;", "SIG02", "Opt<void>"],
        ["type Fn<T> = (value:T)=>void;type Bad = Fn<void>;", "SIG01", "Fn<void>"],
        ["type Id<T> = T;type Bad = Id<>;", "SYN03", ">"],
    ];
    for (const [input, code, spelling] of cases) {
        const outcome = check(input + good);
        assert.equal(outcome.kind(), Rejected, input);
        assert.equal(outcome.diagnostics().count(), 1, input);
        const issue = outcome.diagnostics().at(0);
        const site = issue.span();
        assert.equal(input.slice(site.start(), site.end()), spelling, input);
        assert.equal(issue.code(), code, input);
        if (code === "SIG03") {
            assert.equal(issue.expected(), 1);
            assert.equal(issue.actual(), spelling === "Id" ? 0 : 2);
            assert.equal(issue.related().at(0).span().start(), 5);
        }
    }
});

test("an environment hit pays the key and lookup, not another traversal; every lower ceiling refuses", () => {
    const text = "type Wrap<T> = (x:T)=>T;type A = Wrap<boolean>;type B = Wrap<boolean>;" + good;
    const input = (work: number) => check(text, new ProjectLimits(1, text.length, 25, 0, 1, work, 0xffff_ffff, evaluation));
    const program = input(122).program();
    assert.equal(program.source(program.root().module()).value().nodes().count(), 25);
    const operations = ["binding", "headers", "dependency", "substitution", "bodies", "publication", "selection"];
    const reached = new Set<string>();
    for (let work = 0; work < 122; work++) {
        const outcome = input(work);
        assert.equal(outcome.kind(), Limited, "work " + work);
        const stop = outcome.limit();
        assert.equal(stop.dimension(), "work");
        reached.add(stop.site().operation());
        if (work >= 58 && work < 65) {
            assert.equal(stop.site().operation(), "substitution");
            const site = stop.site().span();
            assert.equal(site?.start(), work < 63 ? text.indexOf("Wrap<boolean>") : text.lastIndexOf("Wrap<boolean>"));
        }
    }
    assert.deepEqual([...reached], operations);
});

test("deeply nested applications use the explicit type stack on both descent and substitution", () => {
    const depth = 8192;
    const text = "type Id<T> = T;type Apply<T> = " + "Id<".repeat(depth) + "T" + ">".repeat(depth)
        + ";type Output = Apply<string>;" + good;
    const limits = (level: number) => new ProjectLimits(1, text.length, 0xffffffff, 0, level, 0xffffffff, 0xffff_ffff, evaluation);
    assert.equal(check(text, limits(depth)).kind(), Accepted);
    const issue = check(text, limits(depth - 1)).limit();
    assert.equal(issue.dimension(), "depth");
    assert.equal(issue.site().span()?.start(), text.lastIndexOf("Id<") + 2);
});

test("substitution respects value positions even when normalization discards the original edge", () => {
    for (const [template, expected] of [
        ["type Inner<T> = T | never;", "SIG02"],
        ["type Inner<T> = T | T;", "SIG02"],
        ["type Inner<T> = (x: T) => void;", "SIG01"],
    ]) {
        const text = template + "type Erase<T> = boolean;type Outer<T> = Erase<Inner<T>>;type Bad = Outer<void>;";
        const result = check(text + good);
        assert.equal(result.kind(), Rejected, text);
        assert.equal(result.diagnostics().at(0).code(), expected);
        assert.equal(result.diagnostics().at(0).span().start(), text.indexOf("Outer<void>"));
    }
    const { program, alias } = checked("type Producer<T> = () => T; type Task = Producer<void>;");
    assert.equal(program.type(program.type(alias(1).type()).value().resultType()).value().kind(), "Void");
});

test("deep and shared template graphs rebuild once per distinct type in an environment", () => {
    const depth = 8192;
    const branches = 100;
    const { program, alias } = checked("type Deep<T> = " + "()=>".repeat(depth) + "T;type Output = Deep<string>;" +
        "type Layer<T> = (input:T) => T;type Nested<T> = " + "Layer<".repeat(branches) + "T" + ">".repeat(branches) +
        ";type Tree = Nested<boolean>;");
    let chain = alias(1).type();
    for (let index = 0; index < depth; index++) chain = program.type(chain).value().resultType();
    assert.equal(program.type(chain).value().kind(), "String");
    let tree = alias(4).type();
    for (let index = 0; index < branches; index++) {
        const callable = program.type(tree).value();
        tree = callable.resultType();
        assert.equal(tree.same(callable.parameterType(0)), true);
    }
    assert.equal(program.type(tree).value().kind(), "Boolean");
});
