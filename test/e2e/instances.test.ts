import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, type NodeRef } from "../reader/client.mjs";
import { evaluation, check, good, observe } from "../fixtures/consumer.ts";

const choices = `class Example<T>{
    matches(value:T):boolean{return is<string>(value);}
    unused():void{}
}
function invoke(a:Example<string>, b:Example<int32>):void{
    a.matches("first");b.matches(42);a.matches("last");
}
type Domain=Example<int32>|Example<string>;` + good;

test("a single template yields distinct, closed uses for different containing types", () => {
    const program = check(choices).program();
    const { item, use, child } = observe(program);
    const invoke = program.entry(use(item(1)).entry()).value();
    const body = invoke.body();
    const method = child(item(0), 2);
    const contexts = program.contexts(method).value();
    assert.equal(contexts.count(), 3);
    assert.equal(program.entries().count(), 4);
    assert.equal(invoke.containingType(), null);
    assert.equal(use(child(item(0), 3)).kind(), "MethodTemplate");
    const template = program.use(method, contexts.at(0)).value();
    assert.equal(template.kind(), "MethodTemplate");
    assert.throws(() => template.entry());
    const calls = [0, 1, 2].map(slot => use(child(child(body, slot), 0)));
    assert.equal(calls[0]!.entry().same(calls[2]!.entry()), true);
    assert.equal(calls[0]!.entry().same(calls[1]!.entry()), false);
    for (const [slot, kind] of ["String", "Int32"].entries()) {
        const call = calls[slot]!;
        const entry = program.entry(call.entry()).value();
        const context = entry.context();
        const read = (node: NodeRef) => program.use(node, context).value();
        const receiver = use(call.receiver()!).type();
        assert.equal(entry.containingType()?.same(receiver), true);
        assert.equal(entry.declaration().same(template.declaration()), true);
        assert.equal(entry.callableType().same(call.callableType()), true);
        assert.equal(read(method).entry().same(call.entry()), true);
        assert.equal(read(method).kind(), "Method");
        assert.equal(read(method).callableType().same(call.callableType()), true);
        const order = program.type(use(item(2)).type()).value();
        const rank = order.alternative(0).same(receiver) ? 0 : 1;
        assert.equal(order.alternative(rank).same(receiver), true);
        assert.equal(context.same(contexts.at(rank + 1)), true);
        assert.equal(program.use(body, context).ok(), false);
        assert.equal(program.exits(invoke.scope(), context).ok(), false);
        assert.equal(program.exits(entry.scope(), context).value().count(), 1);
        const test = child(child(entry.body(), 0), 0);
        const predicate = read(test);
        const operand = read(predicate.argumentAt(0));
        const expected = program.type(receiver).value().typeArgument(0);
        assert.equal(operand.type().same(expected), true);
        assert.equal(operand.storageType().same(expected), true);
        assert.equal(program.type(predicate.matchedType()).value().kind(), slot === 0 ? kind : "Never");
        assert.equal(program.type(predicate.remainingType()).value().kind(), slot === 0 ? "Never" : kind);
        const symbolic = program.use(test, contexts.at(0)).value();
        assert.equal(program.type(symbolic.remainingType()).value().kind(), "Variable");
    }
});

const viaBound = `interface Show<U>{show(input:U):int32;}
class Row<U> implements Show<U>{show(value:U):int32{return 1;}}
class Other implements Show<boolean>{show(value:boolean):int32{return 2;}}
class View<T extends Show<U>,U>{render(item:T,argument:U):int32{return item.show(argument);}}
function start(v:View<Row<string>,string>,w:View<Other,boolean>,x:Row<string>,y:Other):void{
    v.render(x,"input");w.render(y,true);
}` + good;

test("resolve a bound to its declared implementation in the exact enclosing context", () => {
    const program = check(viaBound).program();
    const { use, item, child } = observe(program);
    const body = program.entry(use(item(4)).entry()).value().body();
    const contract = use(child(item(0), 2)).declaration();
    const methods = [child(item(1), 3), child(item(2), 2)];
    for (const [index, method] of methods.entries()) {
        const call = use(child(child(body, index), 0));
        const entry = program.entry(call.entry()).value();
        const node = child(child(entry.body(), 0), 0);
        const read = (site: NodeRef) => program.use(site, entry.context()).value();
        const invocation = read(node);
        const implementation = program.entry(invocation.entry()).value();
        const receiver = read(invocation.receiver()!);
        assert.equal(implementation.containingType()?.same(receiver.type()), true);
        assert.equal(implementation.functionNode().same(method), true);
        assert.equal(implementation.callableType().same(invocation.callableType()), true);
        for (const selected of [invocation, read(invocation.callee()), read(child(invocation.callee(), 1))]) {
            assert.equal(selected.declaration().same(contract), true);
            assert.equal(selected.requirementHead()?.same(invocation.requirementHead()!), true);
            assert.equal(selected.entry().same(invocation.entry()), true);
        }
        const template = program.use(node, program.contexts(node).value().at(0)).value();
        assert.equal(template.declaration().same(contract), true);
        assert.throws(() => template.entry());
    }
});

test("equal callable signatures do not collapse distinct keys, but recursion revisits its own key", () => {
    const text = "class R<T>{first():void{this.second();}second():void{this.first();}}" +
        "function start(a:R<boolean>,b:R<int32>):void{b.first();a.first();b.first();}type Domain=R<int32>|R<boolean>;" + good;
    const program = check(text).program();
    const { item, use, child } = observe(program);
    const body = program.entry(use(item(1)).entry()).value().body();
    const site = (index: number) => use(child(child(body, index), 0));
    assert.equal(site(0).entry().same(site(2).entry()), true);
    assert.equal(site(0).entry().same(site(1).entry()), false);
    assert.equal(site(0).callableType().same(site(1).callableType()), true);
    assert.equal(program.entries().count(), 6);
    for (const position of [0, 1]) {
        const first = program.entry(site(position).entry()).value();
        const forward = program.use(child(child(first.body(), 0), 0), first.context()).value();
        const second = program.entry(forward.entry()).value();
        const back = program.use(child(child(second.body(), 0), 0), second.context()).value();
        assert.equal(back.entry().same(site(position).entry()), true);
        assert.equal(first.containingType()?.same(second.containingType()!), true);
        const order = program.type(use(item(2)).type()).value();
        const rank = order.alternative(0).same(first.containingType()!) ? 0 : 1;
        assert.equal(program.entries().at(rank).same(site(position).entry()), true);
        assert.equal(program.entries().at(rank + 2).same(forward.entry()), true);
    }
});

test("a static call is not a demand on a generic class receiver", () => {
    const text = "class Q<T>{static show():int32{return 1;}}" +
        "class V<U>{f(x:U):int32{return (Q).show();}}function run(v:V<boolean>):void{v.f(true);}" + good;
    const program = check(text).program();
    const { item, child, use } = observe(program);
    const method = program.entry(program.entries().at(1)).value();
    const site = child(child(method.body(), 0), 0);
    const call = program.use(site, method.context()).value();
    assert.equal(call.receiver(), null);
    assert.equal(call.entry().same(use(child(item(0), 2)).entry()), true);
    assert.equal(program.entry(call.entry()).value().containingType(), null);
    const qualifier = program.use(child(child(call.callee(), 0), 0), method.context()).value();
    assert.equal(qualifier.declaration().same(use(item(0)).declaration()), true);
    assert.equal(program.type(qualifier.type()).value().kind(), "Void");
});

test("instance and work ceilings deny the first unpaid concrete request, never an existing recursive reference", () => {
    const run = (text: string, count: number, work = 100_000) =>
        check(text, new ProjectLimits(1, text.length, 2000, 10, 100, work, count, evaluation));
    assert.equal(run(choices, 4).kind(), Accepted);
    const first = run(choices, 3);
    assert.equal(first.kind(), Limited);
    assert.equal(first.limit().site().span()?.start(), choices.indexOf("b.matches"));
    const expand = "class R<T>{grow():void{new R<R<T>>().grow();}}function start(a:R<int32>):void{a.grow();}" + good;
    for (const count of [3, 4, 12, 80]) {
        const result = run(expand, count);
        assert.equal(result.kind(), Limited);
        const refusal = result.limit();
        assert.equal(refusal.dimension(), "instances");
        assert.equal(refusal.used(), count);
        assert.equal(refusal.requested(), 1);
        assert.equal(refusal.site().span()?.start(), expand.indexOf("new R"));
        assert.throws(() => result.program());
    }
    const charges = new Set<string>();
    for (let work = 0; work < 5000; work += 1) {
        const result = run(viaBound, 6, work);
        if (result.kind() === Accepted) {
            assert.equal(charges.has("specialization"), true);
            assert.equal(charges.has("ordering"), true);
            assert.equal(charges.has("conformance"), true);
            return;
        }
        assert.equal(result.kind(), Limited);
        assert.equal(result.limit().dimension(), "work");
        charges.add(result.limit().site().operation());
        assert.throws(() => result.program());
    }
    assert.fail("No full specialization");
});
