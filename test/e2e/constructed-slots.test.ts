import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

function accept(text: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Accepted, text);
    return result.program();
}

function refuse(text: string, code: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Rejected, text);
    assert.throws(() => result.program());
    assert.throws(() => result.program());
    assert.equal(result.diagnostics().at(0).code(), code, text);
}

test("constructor static arguments use an immutable local and preserve exact nominal identity", () => {
    const program = accept("class Dim<N extends comptime<uint32>>{}" +
        "function make():Dim<3>{const size=uint32(3);const local=new Dim<size>();return new Dim<size>();}");
    const { child, use, item } = observe(program);
    const make = program.entry(use(item(1)).entry()).value();
    const body = make.body();
    const size = child(body, 0);
    const local = child(child(body, 1), 1);
    const returned = child(child(body, 2), 0);
    const expected = make.resultType();
    for (const constructionNode of [local, returned]) {
        const construction = use(constructionNode);
        assert.equal(construction.kind(), "Construct");
        assert.equal(construction.argumentCount(), 0);
        assert.equal(construction.type().same(expected), true);
        assert.equal(construction.declaration().same(use(item(0)).declaration()), true);
        const target = use(construction.callee());
        assert.equal(target.kind(), "ConstructorTarget");
        assert.equal(target.type().same(expected), true);
        const argument = use(child(target.node(), 1));
        assert.equal(argument.kind(), "StaticArgument");
        assert.equal(argument.local().same(size), true);
        assert.throws(() => argument.declaration());
        assert.equal(argument.type().same(program.type(expected).value().typeArgument(0)), true);
        assert.equal(program.type(argument.type()).value().staticLow(), 3);
    }
});

test("let and parameter slots named size reject instead of using the outer module value", () => {
    const outer = "const size=uint32(3);class Dim<N extends comptime<uint32>>{}";
    refuse(outer + "function make():Dim<3>{let size=uint32(3);return new Dim<size>();}", "KIND03");
    refuse(outer + "function make(size:uint32):Dim<3>{return new Dim<size>();}", "KIND03");
});

test("literal constructor static arguments remain accepted", () => {
    const program = accept("class Dim<N extends comptime<uint32>>{}function make():Dim<3>{return new Dim<3>();}");
    const { child, use, item } = observe(program);
    const make = program.entry(use(item(1)).entry()).value();
    const construction = use(child(child(make.body(), 0), 0));
    const expected = make.resultType();
    assert.equal(construction.kind(), "Construct");
    assert.equal(construction.type().same(expected), true);
    const target = use(construction.callee());
    assert.equal(target.kind(), "ConstructorTarget");
    const literal = use(child(target.node(), 1));
    assert.equal(literal.kind(), "StaticArgument");
    assert.equal(literal.type().same(program.type(expected).value().typeArgument(0)), true);
});

test("late local annotations and construction resume after an independent required call", () => {
    const declarations = "class Dim<N extends comptime<uint32>> implements ImplicitlyCopyable{}" +
        "function helper():uint32{return uint32(4);}";
    const text = "function make():Dim<3>{const size=uint32(3);const local:Dim<size>=new Dim<size>();" +
        "const bits=comptime(helper());return local;}" + declarations;
    const program = accept(text);
    const { child, item, use } = observe(program);
    const make = program.entry(use(item(0)).entry()).value();
    const local = child(make.body(), 1);
    const declaration = child(local, 1);
    const construction = child(local, 2);
    assert.equal(use(declaration).type().same(make.resultType()), true);
    assert.equal(use(construction).type().same(make.resultType()), true);
    assert.equal(use(child(declaration, 1)).local().same(child(make.body(), 0)), true);
    assert.equal(use(child(child(make.body(), 2), 1)).constant().low(), 4);
    refuse(text.replace("new Dim<size>", "new Dim<5>"), "BODY02");
});

test("closed and forwarded constructor inputs keep their actual defining context", () => {
    const text = "class Dim<N extends comptime<uint32>>{}" +
        "function make<N extends comptime<uint32>>():Dim<N>{const extent=N;return new Dim<extent>();}" +
        "function test():Dim<5>{return make<5>();}";
    const program = accept(text);
    const { child, item, use } = observe(program);
    const caller = program.entry(use(item(2)).entry()).value();
    const callee = program.entry(use(child(child(caller.body(), 0), 0)).entry()).value();
    const target = child(child(child(callee.body(), 1), 0), 0);
    const argument = program.use(child(target, 1), callee.context()).value();
    assert.equal(argument.local().same(child(callee.body(), 0)), true);
    assert.equal(argument.type().same(callee.typeArgument(0)), true);
    assert.equal(program.type(argument.type()).value().staticLow(), 5);
    assert.equal(callee.resultType().same(caller.resultType()), true);
});
