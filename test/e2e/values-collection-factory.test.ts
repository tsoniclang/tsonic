import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

const named = 'import {Fin as Bound} from "tsonic/collections";';

test("the selected factory returns the exact bounded index or absence, even for a known miss", () => {
    const source = named + `
const width:uint32=4;
function forward<N extends comptime<uint32>>(value:uint32):Bound<N>|null{return Bound.from<N>(value);}
function run(value:uint32):void{
    Bound.from<4>(4);
    Bound.from<0>(0);
    Bound.from<width>(value);
    forward<4>(value);
}`;
    const result = check(source + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { child, item, use } = observe(program);
    const library = program.link(child(item(0), 0)).value().valueCore();
    assert.ok(library);
    const body = program.entry(use(item(3)).entry()).value().body();
    const call = (position: number) => use(child(child(body, position), 0));
    const forwarded = program.entry(call(3).entry()).value();
    const factory = child(child(forwarded.body(), 0), 0);
    const specialized = program.use(factory, forwarded.context()).value();
    assert.equal(specialized.kind(), "FinFrom");
    assert.equal(specialized.core()?.same(library), true);
    assert.equal(specialized.argumentAccess(0), "ReadArgument");
    assert.equal(specialized.type().same(call(0).type()), true);
    assert.equal(call(2).type().same(call(0).type()), true);
    assert.equal(call(3).type().same(call(0).type()), true);
    assert.equal(use(child(child(call(2).node(), 1), 0)).declaration().same(use(item(1)).declaration()), true);
    for (const [slot, extent] of [4, 0].entries()) {
        const operation = call(slot);
        assert.equal(operation.kind(), "FinFrom");
        assert.equal(operation.core()?.same(library), true);
        assert.equal(use(operation.callee()).kind(), "FinFactory");
        assert.equal(use(operation.callee()).core()?.same(library), true);
        assert.equal(use(child(operation.callee(), 0)).core()?.same(library), true);
        assert.equal(use(child(operation.callee(), 1)).core()?.same(library), true);
        assert.equal(operation.argumentCount(), 1);
        assert.equal(operation.argumentAccess(0), "ReadArgument");
        const actual = use(operation.argumentAt(0));
        assert.equal(actual.literalLow(), extent);
        assert.equal(program.type(actual.type()).value().kind(), "UInt32");
        assert.throws(() => operation.entry());
        const answer = program.type(call(slot).type()).value();
        assert.equal(answer.kind(), "Union");
        assert.equal(answer.alternativeCount(), 2);
        const choices = [0, 1].map(index => program.type(answer.alternative(index)).value());
        assert.ok(choices.some(type => type.kind() === "Absence"));
        const bounded = choices.find(type => type.kind() === "Fin");
        assert.ok(bounded);
        assert.equal(program.type(bounded.typeArgument(0)).value().staticLow(), extent);
    }
});

test("the actual value receiver selects a factory, including through grouping; parameter shadowing wins", () => {
    const result = check(named + `
class Local{from<N extends comptime<uint32>>(input:uint32):boolean{return true;}}
function shadow(Bound:Local):boolean{return Bound.from<2>(0);}
function group():void{const size:uint32=2;((Bound).from)<size>(1);}` + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { item, child, use } = observe(program);
    const body = (index: number) => program.entry(use(item(index)).entry()).value().body();
    const ordinary = use(child(child(body(2), 0), 0));
    assert.equal(ordinary.kind(), "MethodCall");
    assert.equal(ordinary.core(), null);
    const grouped = use(child(child(body(3), 1), 0));
    assert.equal(grouped.kind(), "FinFrom");
    assert.equal(use(grouped.callee()).kind(), "Group");
    const argument = use(child(child(grouped.node(), 1), 0));
    assert.equal(argument.local().same(child(body(3), 0)), true);
    assert.equal(program.type(argument.type()).value().staticLow(), 2);
});

test("a checked factory holds only its actual read input against other live accesses", () => {
    const prefix = named + "function touch(first:mut<uint32>,second:Bound<2>|null):void{}" +
        "function run(value:mut<uint32>):void{touch(value,Bound.from<2>(";
    assert.equal(check(prefix + "0));}" + good).kind(), Accepted);
    const answer = check(prefix + "value));}" + good);
    assert.equal(answer.kind(), Rejected);
    const issue = answer.diagnostics().at(0);
    assert.equal(issue.code(), "ACCESS03");
    assert.equal(issue.span().start(), prefix.length);
    assert.equal(issue.related().at(0).span().start(), prefix.lastIndexOf("value"));
});

test("an ordinary integer, a different bound, or a missing value import cannot stand in for Fin.from", () => {
    for (const [imports, input, returned, expression, code] of [
        [named, "uint32", "Bound<4>|null", "Bound.from<3>(input)", "BODY02"],
        [named, "uint32", "Bound<4>", "Bound.from<4>(input)", "BODY02"],
        [named, "int32", "Bound<4>|null", "Bound.from<4>(input)", "CALL03"],
        [named, "uint32", "Bound<4>|null", "Bound.from<4>(input,input)", "CALL02"],
        [named, "uint32", "Bound<4>|null", "Bound.from<4>()", "CALL02"],
        [named, "uint32", "Bound<4>|null", "Bound.from<4,5>(input)", "SIG03"],
        [named, "uint32", "Bound<4>|null", "Bound.from(input)", "SIG03"],
        [named, "uint32", "Bound<4>|null", "Bound.from<input>(input)", "KIND03"],
        [named, "uint32", "Bound<4>|null", "new Bound<4>()", "CALL05"],
        [named, "uint32", "Bound<4>", "input", "BODY02"],
        [named.replace("import ", "import type "), "uint32", "Bound<4>|null", "Bound.from<4>(input)", "LINK06"]
    ] as const) {
        const source = imports + "function run(input:" + input + "):" + returned + "{return " + expression + ";}";
        const result = check(source + good);
        assert.equal(result.kind(), Rejected, source);
        assert.equal(result.diagnostics().at(0).code(), code, source);
        assert.throws(() => result.program());
    }
});
