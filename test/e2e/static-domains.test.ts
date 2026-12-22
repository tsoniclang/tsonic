import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

test("static domains expand transparent aliases before interning exact terms", () => {
    const positive = "type Width=uint32;type Identity<T>=T;type Domain=Identity<Width>;" +
        "function width<N extends comptime<Domain>>():Width{return N;}" +
        "const literal=width<4>();const bits:Width=4;const named=width<bits>();";
    const result = check(positive + good);
    assert.equal(result.kind(), Accepted, positive);
    const program = result.program();
    const { child, item, use } = observe(program);
    const literal = use(child(item(4), 1));
    const named = use(child(item(6), 1));
    const term = literal.typeArgument(0);
    assert.equal(named.typeArgument(0).same(term), true);
    assert.equal(literal.entry().same(named.entry()), true);
    const instance = program.entry(literal.entry()).value();
    assert.equal(instance.typeArgument(0).same(term), true);
    const value = program.type(term).value();
    const scalar = use(item(5)).type();
    assert.equal(use(item(5)).constant().low(), 4);
    assert.equal(program.type(scalar).value().kind(), "UInt32");
    assert.equal(instance.resultType().same(scalar), true);
    assert.equal(value.kind(), "StaticValue");
    assert.equal(value.staticLow(), 4);
    assert.equal(value.staticDomain()?.same(scalar), true);
    assert.equal(program.entries().count(), 2);
});

test("static domains cannot be made from floating, text or nominal aliases", () => {
    const definitions = "type Identity<T>=T;type Float=float32;type Text=string;class Token{} " +
        "type FloatDomain=Identity<Float>;type TextDomain=Identity<Text>;" +
        "type AggregateDomain=Identity<Token>;";
    for (const target of ["FloatDomain", "TextDomain", "AggregateDomain"]) {
        const text = definitions + "function bad<N extends comptime<" + target + ">>():void{}";
        const rejected = check(text + good);
        assert.equal(rejected.kind(), Rejected, target);
        assert.equal(rejected.diagnostics().at(0).code(), "KIND01", target);
    }
});

test("domain formation respects forward dependencies and never treats a static name as a type", () => {
    const text = "const value=width<7>();function width<N extends comptime<Id<(Word)>>>():Word{return N;}" +
        "type Word=Choose<3>;type Choose<M extends comptime<uint32>>=int16;type Id<T>=T;";
    const program = check(text + good).program();
    const { use, item } = observe(program);
    const selected = use(item(0));
    assert.equal(program.type(selected.type()).value().kind(), "Int16");
    assert.equal(selected.constant().low(), 7);
    for (const invalid of [
        "function bad<N extends comptime<Id<N>>>():void{}type Id<T>=uint32;",
        "function bad<N extends comptime<T>,T>():void{}",
        "class Dim<N extends comptime<Word>>{}type Word=Dim<3>;",
        "type Word<N extends comptime<Word<1>>>=uint32;",
    ]) {
        const outcome = check(invalid + good);
        assert.equal(outcome.kind(), Rejected, invalid);
        assert.throws(() => outcome.program());
    }
});

test("a named static argument in the domain itself closes before the callable", () => {
    const declarations = "const size:uint32=4;type Domain<N extends comptime<uint32>>=uint32;" +
        "function width<M extends comptime<Domain<size>>>():uint32{return M;}";
    const result = check(declarations + "const named=width<size>();const literal=width<4>();" + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { child, item, use } = observe(program);
    const named = use(child(item(3), 1));
    const literal = use(child(item(4), 1));
    const term = named.typeArgument(0);
    assert.equal(literal.typeArgument(0).same(term), true);
    assert.equal(literal.entry().same(named.entry()), true);
    assert.equal(program.type(term).value().staticDomain()?.same(use(item(0)).type()), true);

    const invalid = declarations + "const bad=width<true>();" + good;
    const rejected = check(invalid);
    assert.equal(rejected.kind(), Rejected);
    const diagnostic = rejected.diagnostics().at(0);
    assert.equal(diagnostic.code(), "KIND03");
    assert.equal(diagnostic.span().start(), invalid.indexOf("true"));
});
