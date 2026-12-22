import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, Rejected, type NodeRef } from "../reader/client.mjs";
import { evaluation, check, good, observe } from "../fixtures/consumer.ts";

function refuse(text: string, code: string) {
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Rejected, text);
    assert.throws(() => outcome.program());
    const finding = outcome.diagnostics().at(0);
    assert.equal(finding.code(), code, text);
    return finding;
}

test("an open call binds once even if the substituted input would tie a different overload", () => {
    const generic = 'function describe<T>(value:T):string{return "generic";}';
    const integer = 'function describe(value:int32):string{return "integer";}';
    for (const family of [generic + integer, integer + generic]) {
        const text = family + "function display<T>(value:T):string{return describe(value);}" +
            "function run():string{return display<int32>(42);}";
        const program = check(text + good).program();
        const { use, child, item } = observe(program);
        const run = program.entry(use(item(3)).entry()).value();
        const root = use(child(child(run.body(), 0), 0));
        const display = program.entry(root.entry()).value();
        const site = child(child(display.body(), 0), 0);
        const template = program.use(site, program.contexts(site).value().at(0)).value();
        const concrete = program.use(site, display.context()).value();
        const describe = program.entry(concrete.entry()).value();
        assert.equal(describe.functionNode().same(item(family.startsWith(generic) ? 0 : 1)), true);
        assert.equal(template.declaration().same(describe.declaration()), true);
        assert.equal(program.type(template.typeArgument(0)).value().kind(), "Variable");
        assert.throws(() => template.entry());
        const real = use(root.argumentAt(0)).type();
        assert.equal(program.type(real).value().kind(), "Int32");
        const target = program.use(concrete.callee(), display.context()).value();
        assert.equal(target.entry().same(concrete.entry()), true);
        for (const selected of [use(root.callee()), root, display, target, concrete, describe]) {
            assert.equal(selected.typeArgumentCount(), 1);
            assert.equal(selected.typeArgument(0).same(real), true);
            assert.throws(() => selected.typeArgument(1));
        }
        assert.equal(run.typeArgumentCount(), 0);
        assert.throws(() => run.typeArgument(0));
        refuse(family + "function run():string{return describe(int32(42));}", "CALL04");
    }
});

test("literal domains wait for typed anchors in either order, otherwise repeated binders agree exactly", () => {
    const header = "function combine<T>(left:T,right:T):void{}";
    const program = check(header + "function run(value:uint32):void{" +
        "combine(value,1);combine(2,value);combine<uint32>(1,2);combine(1,2);combine<uint32|string>(1,\"text\");}" + good).program();
    const { use, child, item } = observe(program);
    const body = program.entry(use(item(1)).entry()).value().body();
    const calls = [0, 1, 2, 3, 4].map(index => use(child(child(body, index), 0)));
    for (const call of calls.slice(0, 3)) {
        assert.equal(call.entry().same(calls[0]!.entry()), true);
        for (const index of [0, 1]) assert.equal(program.type(use(call.argumentAt(index)).type()).value().kind(), "UInt32");
    }
    assert.equal(program.type(calls[3]!.typeArgument(0)).value().kind(), "Int32");
    assert.equal(program.type(calls[4]!.typeArgument(0)).value().kind(), "Union");
    for (const argumentsText of ["1,1.5", "1.5,1", "a,b", "b,a"]) {
        refuse(header + "function use(a:uint32,b:int32):void{combine(" + argumentsText + ");}", "CALL06");
    }
    refuse(header + "function use():void{combine<int32,uint32>(1,1);}", "SIG03");
    refuse("function recur<T>():T{return recur();}", "CALL06");
    refuse("function id<T extends ImplicitlyCopyable>(x:T):T{return x;}function use():uint32{return id(1);}", "BODY02");
    refuse("function id<T>(x:T):T{return x;}function use():boolean{return id(true);}", "BODY04");
});

test("constructor identities survive equal expanded signatures; inference cannot invert an erased alias or guess a head", () => {
    const source = "class Box<T>{}type Wrap<T>=Box<T>;function consume<F extends typefn<1>,T>(box:F<T>):void{}";
    const program = check(source + "function run(value:Box<boolean>):void{" +
        "consume<Box>(value);consume<Wrap>(value);consume<Box,boolean>(value);}" + good).program();
    const { use, child, item } = observe(program);
    const body = program.entry(use(item(3)).entry()).value().body();
    const call = (slot: number) => use(child(child(body, slot), 0));
    assert.equal(call(0).entry().same(call(2).entry()), true);
    assert.equal(call(0).entry().same(call(1).entry()), false);
    assert.equal(call(0).callableType().same(call(1).callableType()), true);
    for (const slot of [0, 1]) {
        const selected = call(slot);
        const entry = program.entry(selected.entry()).value();
        assert.equal(entry.typeArgumentCount(), 2);
        assert.equal(entry.typeArgument(0).same(selected.typeArgument(0)), true);
        const constructor = program.type(entry.typeArgument(0)).value();
        assert.equal(constructor.constructorDeclaration().same(use(item(slot)).declaration()), true);
        assert.equal(program.type(entry.typeArgument(1)).value().kind(), "Boolean");
    }
    refuse(source + "function run(value:Box<boolean>):void{consume(value);}", "CALL06");
    refuse(source + "type Erased<X>=int32;function run():void{consume<Erased>(int32(1));}", "CALL06");
    refuse(source + "class Narrow<X extends Copyable>{}function run(x:Narrow<int32>):void{consume<Narrow,int32>(x);}", "KIND02");
});

const dispatch = `interface Mapper<T>{apply<V>(item:T,other:V):boolean;}
class Probe<T> implements Mapper<T>{apply<W>(item:T,other:W):boolean{return is<W>(item);}}
function invoke<X extends Mapper<T>,T>(mapper:X,item:T):boolean{return mapper.apply(item,1);}
function run(mapper:Probe<boolean>):void{invoke(mapper,true);}`;

test("generic requirements resolve to a method with both its receiver and its own arguments", () => {
    const program = check(dispatch + good).program();
    const { use, child, item } = observe(program);
    const root = program.entry(use(item(3)).entry()).value();
    const call = use(child(child(root.body(), 0), 0));
    const invoke = program.entry(call.entry()).value();
    const site = child(child(invoke.body(), 0), 0);
    const read = (node: NodeRef) => program.use(node, invoke.context()).value();
    const invocation = read(site);
    const entry = program.entry(invocation.entry()).value();
    assert.equal(entry.functionNode().same(child(item(1), 3)), true);
    assert.equal(entry.callableType().same(invocation.callableType()), true);
    assert.equal(entry.containingType()?.same(call.typeArgument(0)), true);
    assert.equal(entry.typeArgumentCount(), 1);
    assert.equal(program.type(entry.typeArgument(0)).value().kind(), "Int32");
    for (const selected of [invocation, read(invocation.callee()), read(child(invocation.callee(), 1))]) {
        assert.equal(selected.typeArgument(0).same(entry.typeArgument(0)), true);
        assert.equal(selected.declaration().same(use(child(item(0), 2)).declaration()), true);
        assert.equal(selected.entry().same(invocation.entry()), true);
    }
    const source = "interface I<X>{} class Q implements I<boolean>{} class C<T>{f<U extends I<T>>(x:U):void{}}";
    assert.equal(check(source + "function run(a:C<boolean>,b:Q):void{a.f(b);}" + good).kind(), Accepted);
    refuse(source + "function run(a:C<string>,b:Q):void{a.f(b);}", "BOUND01");
});

test("callback equations, rejected trials and generic operator slots use the same selection rules", () => {
    const source = `class Point<T>{static [operators.add]<A>(left:Point<A>,right:A):int32{return 1;}}
        function sum<T>(point:Point<T>,amount:T):int32{return point+amount;}
        function run(value:Point<int32>):void{sum(value,1);}`;
    const program = check(source + good).program();
    const { use, child, item } = observe(program);
    const body = program.entry(use(item(2)).entry()).value().body();
    const call = use(child(child(body, 0), 0));
    const sum = program.entry(call.entry()).value();
    const op = program.use(child(child(sum.body(), 0), 0), sum.context()).value();
    assert.equal(op.kind(), "OperatorCall");
    assert.equal(op.typeArgument(0).same(sum.typeArgument(0)), true);
    const implementation = program.entry(op.entry()).value();
    assert.equal(implementation.typeArgument(0).same(op.typeArgument(0)), true);
    assert.equal(implementation.containingType(), null);
    assert.equal(implementation.functionNode().same(child(item(0), 2)), true);
    const apply = "function apply<T>(op:(item:T)=>T,item:T):origins<T,item>{return op(item);}function read(item:uint32):uint32{return item;}";
    assert.equal(check(apply + "function test():uint32{return apply(read,1);}" + good).kind(), Accepted);
    const rejected = "function f<T extends Copyable>(item:T):void{}class Unique{}function f(item:Unique):void{}";
    assert.equal(check(rejected + "function run():void{f(new Unique());}" + good).program().entries().count(), 3);
    refuse(rejected + "function run():void{f<Unique>(new Unique());}", "BOUND01");
});

test("void is permitted as a result but not hidden through a chain of type arguments in value positions", () => {
    const sink = "function sink<T>():void{let value:T;}";
    const transit = "function forward<U>():void{sink<U>();}function hop<V>():void{forward<V>();}";
    const call = "function run():void{hop<void>();}";
    for (const text of [sink + transit + call, call + transit + sink]) {
        const finding = refuse(text, "SIG05");
        assert.equal(finding.span().start(), text.indexOf("hop<void>") + 4);
    }
    refuse("class Box<T>{}function f<F extends typefn<1>,U,V>(x:U|int32,y:V):void{}function run():void{f<Box,void>(3,true);}", "SIG02");
    refuse("function inspect<T>():void{is<T>(1);}function run():void{inspect<void>();}", "SIG01");
    const text = "function call<T>(run:()=>T):T{return run();}function noop():void{}function use():void{call<void>(noop);}";
    assert.equal(check(text + good).kind(), Accepted);
});

test("a generic implementation cannot add a value requirement to a result-only slot, even through a helper", () => {
    const head = "interface Service{apply<T>():void;}";
    const implementation = "class Concrete implements Service{apply<U>():void{sink<U>();}}";
    const sink = "function sink<X>():void{let item:X;}";
    const dispatch = "function call<A extends Service>(a:A):void{a.apply<void>();}function run(c:Concrete):void{call(c);}";
    for (const text of [head + implementation + sink, sink + implementation + head + dispatch]) {
        const diagnostic = refuse(text, "IMPL02");
        assert.equal(diagnostic.span().start(), text.indexOf("apply<U>"));
        assert.equal(diagnostic.related().at(0).span().start(), text.indexOf("apply<T>"));
    }
    const stronger = head.replace("apply<T>", "apply<T extends Movable>");
    assert.equal(check(stronger + implementation + sink + good).kind(), Accepted);
    const unrestricted = implementation.replace("sink<U>();", "");
    assert.equal(check(head + unrestricted + dispatch + good).kind(), Accepted);
});

test("recursive demand deduplicates exact arguments and stops expanding arguments at the declared ceiling", () => {
    const repeated = "function loop<T>():void{loop<T>();}function run():void{loop<int32>();loop<string>();}" + good;
    const program = check(repeated).program();
    assert.equal(program.entries().count(), 4);
    const { item, use, child } = observe(program);
    const body = program.entry(use(item(1)).entry()).value().body();
    for (const slot of [0, 1]) {
        const call = use(child(child(body, slot), 0));
        const entry = program.entry(call.entry()).value();
        const next = program.use(child(child(entry.body(), 0), 0), entry.context()).value();
        assert.equal(next.entry().same(call.entry()), true);
    }
    const expand = "class Cell<T>{}function loop<T>():void{loop<Cell<T>>();}function run():void{loop<int32>();}" + good;
    for (const cap of [3, 7, 32]) {
        const refusal = check(expand, new ProjectLimits(1, expand.length, 2000, 10, 100, 100_000, cap, evaluation));
        assert.equal(refusal.kind(), Limited);
        assert.equal(refusal.limit().dimension(), "instances");
        assert.equal(refusal.limit().used(), cap);
        assert.equal(refusal.limit().site().span()?.start(), expand.indexOf("loop<Cell"));
        assert.throws(() => refusal.program());
    }
});

test("every work prefix of generic interface dispatch is either refused without a partial program or complete", () => {
    const text = dispatch + good;
    const reached = new Set<string>();
    for (let work = 0; work < 5000; work += 1) {
        const outcome = check(text, new ProjectLimits(1, text.length, 2000, 10, 100, work, 4, evaluation));
        if (outcome.kind() === Accepted) {
            for (const phase of ["candidate", "specialization", "substitution", "ordering", "conformance"]) {
                assert.equal(reached.has(phase), true, phase);
            }
            return;
        }
        assert.equal(outcome.kind(), Limited);
        assert.throws(() => outcome.program());
        assert.equal(outcome.limit().dimension(), "work");
        reached.add(outcome.limit().site().operation());
    }
    assert.fail("no accepted work prefix");
});
