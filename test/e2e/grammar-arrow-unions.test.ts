import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

const integer = "((n:int32)=>int32)";
const predicate = "((b:boolean)=>boolean)";

test("a closure keeps its own callable type at injection into a destination with absence", () => {
    for (const destination of [integer + "|undefined", "null|" + integer]) {
        const result = check("function run():void{const callback:" + destination + "=x=>x;}" + good);
        assert.equal(result.kind(), Accepted);
        const program = result.program();
        const { item, child, use } = observe(program);
        const body = program.entry(use(item(0)).entry()).value().body();
        const local = child(body, 0);
        const arrow = child(local, 2);
        const union = program.type(use(local).type()).value();
        const actual = use(arrow).type();
        assert.equal(union.kind(), "Union");
        assert.equal(union.alternativeCount(), 2);
        assert.equal(union.alternative(0).same(actual) || union.alternative(1).same(actual), true);
        assert.equal(program.type(actual).value().kind(), "Callable");
        assert.equal(program.type(use(child(arrow, 0)).type()).value().kind(), "Int32");
    }
});

test("written components, not body operations, distinguish arms of one union", () => {
    for (const destination of [integer + "|" + predicate, predicate + "|" + integer]) {
        const prefix = "function run():void{const f:" + destination + "=";
        const ambiguous = check(prefix + "x=>x+int32(1);}" + good);
        assert.equal(ambiguous.kind(), Rejected);
        assert.equal(ambiguous.diagnostics().at(0).code(), "ARROW01");
        for (const literal of ["(x:int32)=>x+1", "(x):int32=>x+1", "(x:boolean)=>!x"]) {
            const result = check(prefix + literal + ";}" + good);
            assert.equal(result.kind(), Accepted, literal);
        }
    }
});

test("input grants and result origin slots distinguish otherwise identical callable arms", () => {
    const result = check(`
        function run():void {
            const update: ((x:mut<int32>)=>void) | ((x:int32)=>void) = (value:mut<int32>)=>{value=1;};
            const pick: ((a:int32,b:int32)=>borrow<int32,a>) | ((a:int32,b:int32)=>borrow<int32,b>)
                = (left,right):borrow<int32,right>=>right;
        }` + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { item, child, use } = observe(program);
    const body = program.entry(use(item(0)).entry()).value().body();
    const update = program.type(use(child(child(body, 0), 2)).type()).value();
    const pick = program.type(use(child(child(body, 1), 2)).type()).value();
    assert.equal(update.parameterAccess(0), "MutArgument");
    assert.equal(pick.originCount(), 1);
    assert.equal(pick.originParameter(0), 1);
});

test("an exact callable outranks inclusion, while distinct overload bodies test their own arms", () => {
    const optional = "function select(f:" + integer + "|undefined):void{}";
    for (const [other, literal] of [[integer, "x=>x"], [predicate, "x=>!x"]] as const) {
        const exact = "function select(f:" + other + "):void{}";
        for (const family of [optional + exact, exact + optional]) {
            const result = check(family + "function run():void{select(" + literal + ");}" + good);
            assert.equal(result.kind(), Accepted);
            const program = result.program();
            const { item, child, use } = observe(program);
            const body = program.entry(use(item(2)).entry()).value().body();
            const call = use(child(child(body, 0), 0));
            assert.equal(call.entry().same(use(item(family.startsWith(exact) ? 0 : 1)).entry()), true);
            assert.equal(use(call.argumentAt(0)).type().same(program.type(call.callableType()).value().parameterType(0)), true);
        }
    }
});

test("one structural callable head exposes only written generic equations", () => {
    const generic = "function accept<T>(fn:((x:T)=>T)|undefined):void{}";
    const result = check(generic + `
        function run():void {
            accept((x:int8)=>x);
            accept((x:int8):int8=>x);
            accept<int8>(x=>x);
        }` + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { item, child, use } = observe(program);
    const body = program.entry(use(item(1)).entry()).value().body();
    for (let slot = 0; slot < 3; slot += 1) {
        const call = use(child(child(body, slot), 0));
        assert.equal(program.type(call.typeArgument(0)).value().kind(), "Int8");
        assert.equal(program.type(use(call.argumentAt(0)).type()).value().kind(), "Callable");
    }
    const unresolved = check(generic + "function run():void{accept(x=>int8(1));}" + good);
    assert.equal(unresolved.kind(), Rejected);
    assert.equal(unresolved.diagnostics().at(0).code(), "CALL06");
});

test("explicit, later and defaulted anchors filter union equations before contextual typing", () => {
    const input = "((x:T,y:int32)=>int32)|((x:boolean,y:int32)=>origins<U,y>)";
    const families = "function direct<T,U>(fn:" + input + "):void{}" +
        "function call<T,U>(fn:" + input + ", seed:T):void{}" +
        "function reverse<T,U>(seed:T, fn:" + input + "):void{}";
    const arrow = "(x:boolean,y):int32=>y";
    const result = check(families + "function run():void{" +
        "direct<int8>(" + arrow + ");" +
        "call(" + arrow + ",int8(2));" +
        "reverse(int8(2)," + arrow + ");" +
        "call(" + arrow + ",2);}" + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { item, child, use } = observe(program);
    const body = program.entry(use(item(3)).entry()).value().body();
    for (let index = 0; index < 4; index += 1) {
        const call = use(child(child(body, index), 0));
        if (index < 3) assert.equal(program.type(call.typeArgument(0)).value().kind(), "Int8");
        assert.equal(program.type(call.typeArgument(1)).value().kind(), "Int32");
        const closure = program.type(use(call.argumentAt(index === 2 ? 1 : 0)).type()).value();
        assert.equal(program.type(closure.parameterType(1)).value().kind(), "Int32");
    }
    for (const args of ["call(" + arrow + ",true)", "reverse(true," + arrow + ")", "direct<boolean>(" + arrow + ")"]) {
        const refusal = check(families + "function run():void{" + args + ";}" + good);
        assert.equal(refusal.kind(), Rejected, args);
        assert.equal(refusal.diagnostics().at(0).code(), "CALL06");
    }
});

test("a later callable supplies the missing arm discriminator for an earlier established value", () => {
    const first = "first:((x:U)=>int32)|((x:boolean)=>V)";
    const second = "second:((x:T)=>int8)|((x:boolean)=>U)";
    for (const reverse of [false, true]) {
        const parameters = reverse ? second + "," + first : first + "," + second;
        const argumentsList = reverse ? "b,a" : "a,b";
        const result = check("function run<T,U,V>(" + parameters + ",seed:T):void{}" +
            "function apply():void{const a=(x:boolean):int32=>1;const b=(x:boolean):int8=>1;" +
            "run(" + argumentsList + ",int32(2));}" + good);
        assert.equal(result.kind(), Accepted);
        const program = result.program();
        const { item, child, use } = observe(program);
        const body = program.entry(use(item(1)).entry()).value().body();
        const call = use(child(child(body, 2), 0));
        assert.equal(program.type(call.typeArgument(0)).value().kind(), "Int32");
        assert.equal(program.type(call.typeArgument(1)).value().kind(), "Int8");
        assert.equal(program.type(call.typeArgument(2)).value().kind(), "Int32");
    }
});

test("leading union punctuation keeps semantic membership, component checks and origin slots", () => {
    const source = `type Single = | int32;
        function first(a:Single,b:int32):borrow<int32, | a | b>{return a;}
        function same<T extends & ImplicitlyCopyable>(arg:T):T {return arg;}
        function useValue():void{
            const callback: | ((v:Single)=>int32) | undefined = x=>x;
            same<| int32>(1);
        }`;
    const result = check(source + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { item, use, child } = observe(program);
    const signature = program.type(use(item(1)).callableType()).value();
    assert.equal(signature.originCount(), 2);
    assert.equal(signature.originParameter(0), 0);
    assert.equal(signature.originParameter(1), 1);
    const body = program.entry(use(item(3)).entry()).value().body();
    const call = use(child(child(body, 1), 0));
    assert.equal(program.type(call.typeArgument(0)).value().kind(), "Int32");
    const invalid = check("type Illegal=|void;" + good);
    assert.equal(invalid.kind(), Rejected);
    assert.equal(invalid.diagnostics().at(0).code(), "SIG02");
});
