import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, type NodeRef, ProjectLimits, Rejected } from "../reader/client.mjs";
import { check, evaluation, good, observe } from "../fixtures/consumer.ts";

const contracts = `interface Mark<T> {}
class Sample implements Mark<int32> {}
interface Mapper<T> { apply<U extends Mark<T>>(value: U): void; }
class First implements Mapper<int32>, Mapper<string> {
    apply<Item>(sample:Item): void {}
}
class Second implements Mapper<string>, Mapper<int32> {
    apply<Other>(sample:Other): void {}
}`;

function run(bounds: string) {
    return contracts + `
function invoke<X extends ${bounds}>(mapper:X, value:Sample): void {
    mapper.apply(value);
}
function run(first:First, second:Second, sample:Sample): void {
    invoke(first, sample);
    invoke(second, sample);
}` + good;
}

function refuse(text: string, code: string) {
    const outcome = check(text);
    assert.equal(outcome.kind(), Rejected, text);
    assert.equal(outcome.diagnostics().at(0).code(), code);
    assert.throws(() => outcome.program());
}

test("a generic requirement uses the proving head and fulfills the same occurrence at both receivers", () => {
    for (const bounds of ["Mapper<string>&Mapper<int32>", "Mapper<int32>&Mapper<string>"]) {
        const result = check(run(bounds));
        assert.equal(result.kind(), Accepted, bounds);
        const program = result.program();
        const { item, use, child } = observe(program);
        const requirement = use(child(item(2), 2)).declaration();
        const binder = child(child(item(5), 1), 0);
        const head = child(child(binder, bounds.startsWith("Mapper<int32>") ? 1 : 2), 0);
        const body = program.entry(use(item(6)).entry()).value().body();
        for (const index of [1, 0]) {
            const call = use(child(child(body, index), 0));
            const entry = program.entry(call.entry()).value();
            const read = (site: NodeRef) => program.use(site, entry.context()).value();
            const operation = child(child(entry.body(), 0), 0);
            const selected = read(operation);
            const symbolic = program.use(operation, program.contexts(operation).value().at(0)).value();
            assert.equal(symbolic.requirementHead()?.same(head), true);
            assert.throws(() => symbolic.entry());
            for (const part of [selected, read(selected.callee()), read(child(selected.callee(), 1))]) {
                assert.equal(part.requirementHead()?.same(head), true);
                assert.equal(part.declaration().same(requirement), true);
                assert.equal(part.entry().same(selected.entry()), true);
            }
            const implementation = program.entry(selected.entry()).value();
            const claim = child(child(child(item(3 + index), 1), index), 0);
            const witness = program.implementation(claim, requirement).value();
            assert.equal(witness.same(implementation.declaration()), true);
            assert.equal(implementation.functionNode().same(child(item(3 + index), 2)), true);
            assert.equal(implementation.containingType()?.same(call.typeArgument(0)), true);
            assert.equal(implementation.typeArgument(0).same(selected.typeArgument(0)), true);
            assert.equal(implementation.callableType().same(selected.callableType()), true);
        }
    }
});

test("equivalent successes count once; no proof and missing outer claim still fail", () => {
    const input = run("Mapper<string>&Mapper<int32>");
    const both = input.replace("implements Mark<int32>", "implements Mark<int32>, Mark<string>");
    assert.equal(check(both).kind(), Accepted);
    refuse(input.replace("implements Mark<int32>", ""), "BOUND01");
    refuse(input.replace("Mapper<int32>, Mapper<string>", "Mapper<int32>"), "BOUND01");
});

test("distinct requirement declarations or projected signatures never merge by equal concrete type", () => {
    const separate = "interface A{f<V>(value:V):void;}interface B{f<W>(other:W):void;}";
    const single = "interface Mapper<T>{f<V>(value:V,other:T):void;}";
    for (const bounds of ["A&B", "B&A"]) {
        refuse(separate + "function use<X extends " + bounds + ">(item:X):void{item.f(true);}" + good, "CALL04");
    }
    for (const bounds of ["Mapper<int8>&Mapper<uint8>", "Mapper<uint8>&Mapper<int8>"]) {
        refuse(single + "function use<X extends " + bounds + ">(item:X):void{item.f(true,1);}" + good, "CALL04");
    }
    for (const bounds of ["Mapper<int32>&Mapper<string>", "Mapper<string>&Mapper<int32>"]) {
        const source = "interface Mapper<T>{apply<F extends typefn<1>>(value:F<T>):void;}" +
            "function use<X extends " + bounds + ">(item:X):void{item.apply<Input>(1);}" + good;
        assert.equal(check("type Input<T>=T;" + source).kind(), Accepted);
        refuse("type Input<T>=int32;" + source, "CALL04");
    }
});

test("every work refusal while finding a later proof withholds the entire checked program", () => {
    const text = run("Mapper<string>&Mapper<int32>");
    const sites = new Set<string>();
    for (let work = 0; work < 2000; work += 1) {
        const result = check(text, new ProjectLimits(1, text.length, 500, 10, 30, work, 32, evaluation));
        if (result.kind() === Accepted) {
            assert.ok(sites.has("candidate"));
            assert.ok(sites.has("conformance"));
            return;
        }
        assert.equal(result.kind(), Limited);
        assert.throws(() => result.program());
        sites.add(result.limit().site().operation());
    }
    assert.fail("work budget did not reach the successful second head");
});
