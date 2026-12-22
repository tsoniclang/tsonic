import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, observe } from "../fixtures/consumer.ts";

test("assignment, nested result and constructor supply the actual input or result context", () => {
    const result = check(`class Handler { constructor(callback:(input:int8)=>int8){} }
        export function main():void {
            let callback:()=>int8;
            callback = () => 17;
            callback();
            const factory:()=>()=>int8 = () => () => 17;
            new Handler(input => input);
        }`);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { use, child } = observe(program);
    const body = program.entry(program.root().entry()).value().body();
    const assignment = use(child(child(body, 1), 0));
    assert.equal(assignment.kind(), "InitializeLocal");
    assert.equal(assignment.local().same(child(body, 0)), true);
    const arrow = use(child(assignment.node(), 1));
    const invoke = use(child(child(body, 2), 0));
    assert.equal(invoke.kind(), "ValueCall");
    assert.equal(program.type(invoke.type()).value().kind(), "Int8");
    const factory = use(child(child(body, 3), 2));
    const inner = use(child(factory.node(), 0));
    assert.equal(factory.kind(), "Closure");
    assert.equal(program.type(factory.type()).value().resultType().same(inner.type()), true);
    for (const literal of [arrow, inner]) {
        assert.equal(literal.kind(), "Closure");
        assert.equal(program.type(literal.type()).value().resultType().same(invoke.type()), true);
        assert.equal(use(child(literal.node(), 0)).type().same(invoke.type()), true);
    }
    const construct = use(child(child(body, 4), 0));
    assert.equal(construct.kind(), "Construct");
    const argument = use(child(construct.node(), 1));
    assert.equal(argument.kind(), "Closure");
    const parameter = use(child(argument.node(), 0));
    assert.equal(parameter.kind(), "ArrowParameter");
    assert.equal(parameter.type().same(invoke.type()), true);
    assert.equal(use(child(argument.node(), 1)).local().same(parameter.node()), true);
});

test("a missing or invalid arrow context never publishes unchecked syntax", () => {
    for (const [statement, code, site] of [
        ["const value = () => 17;", "ARROW01", "() => 17"],
        ["const value = input => input;", "ARROW01", "input"],
        ["const callback: () => int8 = 17;", "BODY02", "17"],
        ["const callback: () => int32 = () => true;", "BODY02", "true"],
        ["const value = (input: void): int8 => 17;", "SIG01", "void"],
        ["const value = (): void => false;", "BODY02", "false"],
        ["const value: (input:mut<int32>)=>void = (input:int32):void=>{};", "BODY02", "(input:int32):void=>{}"],
    ] as const) {
        const text = "export function main():void{" + statement + "}";
        const result = check(text);
        assert.equal(result.kind(), Rejected, statement);
        const issue = result.diagnostics().at(0);
        assert.equal(issue.code(), code);
        assert.equal(text.slice(issue.span().start(), issue.span().end()), site);
        assert.throws(() => result.program());
    }
});
