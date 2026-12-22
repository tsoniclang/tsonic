import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, Rejected } from "../reader/client.mjs";
import { evaluation, check, good } from "../fixtures/consumer.ts";

test("an uncalled generic function has a checked body, symbolic slots and no concrete entry", () => {
    const text = "type T = string; type Callback<V> = (value:V)=>void; " +
        "export function accept<T,U>(consume: Callback<T>, other: U, T: T):void {}" +
        "function keep(input:T):void {}" + good + "function unused<T>():void {}";
    const result = check(text);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const source = program.source(program.root().module()).value();
    const roots = source.node(source.root()).value().children();
    const entries = program.entries();
    assert.equal(entries.count(), 2);
    const keep = program.entry(entries.at(0)).value();
    const main = program.entry(entries.at(1)).value();
    assert.equal(keep.name(), "keep");
    assert.equal(program.type(program.type(keep.callableType()).value().parameterType(0)).value().kind(), "String");
    assert.equal(main.functionNode().same(roots.at(4)), true);
    assert.equal(main.context().same(program.contexts(roots.at(4)).value().at(0)), true);
    assert.equal(program.root().entry().same(entries.at(1)), true);
    for (const index of [2, 5]) {
        const node = roots.at(index);
        const context = program.contexts(node).value().at(0);
        const use = program.use(node, context).value();
        assert.equal(use.kind(), "FunctionTemplate");
        assert.throws(() => use.entry());
        const declaration = program.declaration(use.declaration()).value();
        assert.equal(declaration.definition().same(node), true);
        const parameters = declaration.typeParameterCount();
        assert.equal(parameters, index === 2 ? 2 : 1);
        const type = program.use(declaration.typeParameter(0), context).value().type();
        assert.equal(program.type(type).value().variableOwner().same(use.declaration()), true);
        const signature = program.type(use.callableType()).value();
        assert.equal(signature.parameterCount(), index === 2 ? 3 : 0);
        if (index === 2) {
            const callback = program.type(signature.parameterType(0)).value();
            assert.equal(callback.parameterType(0).same(type), true);
            assert.equal(program.type(signature.parameterType(1)).value().variablePosition(), 1);
            assert.equal(signature.parameterType(2).same(type), true);
        }
        const children = source.node(node).value().children();
        const block = children.at(children.count() - 1);
        const scope = program.use(block, context).value().scope();
        assert.equal(program.exits(scope, context).value().at(0).block().same(block), true);
        assert.equal(program.exits(scope, main.context()).issue().code(), "REF04");
        assert.equal(program.exits(main.scope(), context).issue().code(), "REF04");
        assert.equal(program.use(node, main.context()).issue().code(), "REF04");
    }
});

test("generic overload domains compare positions through aliases, nested arrows and reordered union arms", () => {
    const prefix = "type Both<A,B> = (left:A) => (right:B) => A | B;" +
        "function f<T,U>(callback: Both<T,U>): void {}" +
        "function f<T,U>(callback: Both<U,T>): void {}" +
        "function f<T,U,V>(callback: Both<T,U>): void {}";
    assert.equal(check(prefix + good).kind(), Accepted);
    const collisions: [number, string][] = [
        [0, "function f<X,Y>(action: (one:X) => (two:Y) => Y | X): void {}"],
        [1, "function f<X,Y>(action: Both<Y,X>): void {}"],
        [2, "function f<X,Y,Z>(action: Both<X,Y>): void {}"],
    ];
    const sites = [...prefix.matchAll(/function f/g)].map(match => match.index + 9);
    for (const [slot, input] of collisions) {
        const outcome = check(prefix + input + good);
        assert.equal(outcome.kind(), Rejected);
        const problems = outcome.diagnostics();
        assert.equal(problems.count(), 1);
        const issue = problems.at(0);
        assert.equal(issue.code(), "BIND01");
        assert.equal(issue.span().start(), prefix.length + 9);
        assert.equal(issue.related().at(0).span().start(), sites[slot]);
    }
    const distinct = "function f<T>(): void {}function f<T,U>(): void {}function f(): void {}";
    assert.equal(check(distinct + good).kind(), Accepted);
    const duplicate = check(distinct + "function f<R>(): R {}" + good).diagnostics();
    assert.equal(duplicate.count(), 2);
    assert.equal(duplicate.at(0).code(), "BIND01");
    assert.equal(duplicate.at(1).code(), "BODY01");
});

test("templates cannot evade entry, scope, or return checks", () => {
    const cases: [string, string, string][] = [
        ["export function ma\\u0069n<T>():void {}", "ENTRY05", "<T>"],
        [good + "function main<T>():void {}", "ENTRY04", "main"],
        ["function main<T>():void {}" + good, "ENTRY04", "main"],
        ["export function main<T>(x:T):void {}function main<U>(y:U):void {}", "BIND01", "main"],
        ["function f<T,T>():void {}" + good, "BIND01", "T"],
        ["function f<T>():void {}function g(x:T):void {}" + good, "BIND02", "T"],
        ["function f<T>(x:T):T {}" + good, "BODY01", "}"],
        ["function f<T>(x:T<string>):void {}" + good, "SIG04", "T"],
    ];
    for (const [text, code, token] of cases) {
        const result = check(text);
        assert.equal(result.kind(), Rejected, text);
        const issues = result.diagnostics();
        assert.equal(issues.count(), 1, text);
        const first = issues.at(0);
        assert.equal(first.code(), code, text);
        assert.equal(text.slice(first.span().start(), first.span().end()), token, text);
    }
});

test("comparison charges only input renaming, before traversing each nested input", () => {
    const text = "function f<T>(item:T):void {}function f<U>(item:(x:U)=>U):void {}" + good;
    const checked = check(text).program();
    const source = checked.source(checked.root().module()).value();
    const nodes = source.nodes().count();
    const cost = 4 * nodes + 4 + 5 + 8 + 1;
    const run = (work: number) => check(text, new ProjectLimits(1, text.length, nodes, 0, 1, work, 0xffff_ffff, evaluation));
    assert.equal(run(cost).kind(), Accepted);
    const site = text.indexOf("f<U>");
    for (let work = 0; work < cost; work++) {
        const result = run(work);
        assert.equal(result.kind(), Limited);
        if (work >= 2 * nodes + 4 && work < 2 * nodes + 9) {
            const reason = result.limit().site();
            assert.equal(reason.operation(), "substitution");
            assert.equal(reason.span()?.start(), site);
        }
    }
});
