import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

test("an unrestricted constructor must admit arbitrary inputs, even if this particular input has the capability", () => {
    for (const bound of ["Copyable", "Drawable"]) {
        const setup = "type Apply<F extends typefn<1>,T>=F<T>;interface Drawable{draw():int32;}" +
            "class Pixel implements ImplicitlyCopyable,Drawable{draw():int32{return 0;}}" +
            "class Restricted<T extends " + bound + ">{}";
        const direct = setup + "type Invalid=Apply<Restricted,Pixel>;";
        const invalid = check(direct + good);
        assert.equal(invalid.kind(), Rejected);
        const diagnostic = invalid.diagnostics().at(0);
        assert.equal(diagnostic.code(), "KIND02");
        assert.equal(diagnostic.span().start(), direct.lastIndexOf("Restricted"));
        assert.equal(diagnostic.related().at(0).span().start(), direct.indexOf("F extends"));
        const alias = setup + "type Invalid<U>=Restricted<U>;";
        const forwarded = check(alias + good);
        assert.equal(forwarded.kind(), Rejected);
        assert.equal(forwarded.diagnostics().at(0).code(), "BOUND01");
        assert.equal(forwarded.diagnostics().at(0).span().start(), alias.lastIndexOf("U"));
        const fixed = setup + "class Pair<A,B extends " + bound + ">{}type Fixed<T>=Pair<T,Pixel>;" +
            "type Result=Apply<Fixed,boolean>;type Expected=Pair<boolean,Pixel>;";
        const valid = check(fixed + good);
        assert.equal(valid.kind(), Accepted);
        const { item, use } = observe(valid.program());
        assert.equal(use(item(6)).type().same(use(item(7)).type()), true);
    }
});

const definition = `class Box<T> {}
type Wrap<T>=Box<T>;
function probe<F extends typefn<1>, T, N extends comptime<uint32>>(value: F<T>): int32 {
    is<F<T>>(value);
    return int32(1) << N;
}`;

test("a combined constructor, ordinary and static key shares only the exact repetition", () => {
    const outcome = check(definition + `function run(value:Box<boolean>,other:Box<int32>):void {
        probe<Box, boolean, 3>(value);
        probe<Wrap, boolean, 3>(value);
        probe<Box, boolean, 4>(value);
        probe<Box, int32, 3>(other);
        probe<Box, boolean, 3>(value);
    }` + good);
    assert.equal(outcome.kind(), Accepted);
    const program = outcome.program();
    const { item, child, use } = observe(program);
    const caller = program.entry(use(item(3)).entry()).value();
    const call = (slot: number) => use(child(child(caller.body(), slot), 0));
    const first = call(0);
    assert.equal(first.entry().same(call(4).entry()), true);
    assert.equal(first.callableType().same(call(1).callableType()), true);
    const body = program.entry(first.entry()).value().body();
    const count = child(child(child(body, 1), 0), 1);
    const contexts = program.contexts(count).value();
    assert.equal(contexts.count(), 5);
    assert.equal(program.use(count, caller.context()).ok(), false);
    assert.throws(() => program.use(count, contexts.at(0)).value().constant().low());
    for (const order of [[0, 1, 2, 3], [3, 2, 1, 0]]) {
        for (const slot of order) {
            const selected = call(slot);
            for (let prior = 0; prior < slot; prior += 1) assert.equal(selected.entry().same(call(prior).entry()), false);
            const entry = program.entry(selected.entry()).value();
            const head = program.type(entry.typeArgument(0)).value();
            assert.equal(head.constructorDeclaration().same(use(item(slot === 1 ? 1 : 0)).declaration()), true);
            assert.equal(program.type(entry.typeArgument(1)).value().kind(), slot === 3 ? "Int32" : "Boolean");
            const expected = slot === 2 ? 4 : 3;
            assert.equal(program.type(entry.typeArgument(2)).value().staticLow(), expected);
            assert.equal(program.use(count, entry.context()).value().constant().low(), expected);
        }
    }
});

test("a size-dependent violation identifies the symbolic use and the exact bad specialization", () => {
    const invalid = "probe<Box, boolean, 32>(value);";
    const valid = "probe<Wrap, boolean, 3>(value);";
    for (const calls of [invalid + valid, valid + invalid]) {
        const text = definition + "function run(value:Box<boolean>):void{" + calls + "}" + good;
        const outcome = check(text);
        assert.equal(outcome.kind(), Rejected);
        assert.throws(() => outcome.program());
        assert.equal(outcome.diagnostics().count(), 1);
        const finding = outcome.diagnostics().at(0);
        assert.equal(finding.code(), "NUM04");
        assert.equal(finding.span().start(), text.indexOf("N;"));
        assert.equal(finding.related().at(1).span().start(), text.indexOf(invalid));
    }
});
