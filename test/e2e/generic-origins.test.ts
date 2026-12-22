import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

test("method and operator inference use the same specialized callable as a scalar function", () => {
    const text = `
        class Box<T>{
            run<U>(x:U, op:(arg:U)=>U):void{}
            static [operators.add]<A>(b:Box<A>,op:(arg:A)=>A):int8{return 1;}
        }
        function identity(x:int8):int8{return x;}
        function use(box:Box<int8>,x:int8):void{
            box.run(x,identity);
            box+identity;
        }`;
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Accepted);
    const program = outcome.program();
    const { use, child, item } = observe(program);
    const body = program.entry(use(item(2)).entry()).value().body();
    const signature = use(item(1)).callableType();
    for (const slot of [0, 1]) {
        const call = use(child(child(body, slot), 0));
        const selected = program.entry(call.entry()).value();
        const parameter = program.type(selected.callableType()).value().parameterType(1);
        assert.ok(parameter.same(signature));
    }
});

test("two eligible roots require a named provider even when a later use chooses a scalar", () => {
    const text = "function choose<T>(x:T,y:T):T{while(true){}}";
    const result = check(text + good);
    assert.equal(result.kind(), Rejected);
    assert.equal(result.diagnostics().at(0).code(), "ORIGIN01");
    assert.equal(check(text.replace("):T", "):origins<T,x>") + good).kind(), Accepted);
});

test("two union arms keep distinct loan providers in both orders", () => {
    const a = "((x:T,y:T)=>borrow<T,x>)";
    const b = "((x:T,y:T)=>borrow<T,y>)";
    for (const union of [a + "|" + b, b + "|" + a]) {
        const text = "function accept<T>(fn:" + union + "):void{}" +
            "function first(x:int8,y:int8):borrow<int8,x>{return x;}" +
            "function run():void{accept(first);}";
        const result = check(text + good);
        assert.equal(result.kind(), Accepted);
        const program = result.program();
        const { use, child, item } = observe(program);
        const body = program.entry(use(item(2)).entry()).value().body();
        const call = use(child(child(body, 0), 0));
        const selected = program.type(use(call.argumentAt(0)).type()).value();
        assert.equal(selected.originCount(), 1);
        assert.equal(selected.originParameter(0), 0);
    }
});

test("a generic forwarder cannot return a view or a closure backed by a local", () => {
    const view = "class View{value:borrow<int8,x>;constructor(x:int8){this.value=x;}}";
    const pass = "function pass<T>(x:owned<T>):T{return move(x);}";
    for (const [type, value] of [["View", "new View(local)"], ["()=>int8", "():int8=>local"]] as const) {
        const text = view + pass + "function leak(x:int8):" + type +
            "{let local:int8=2;const held=" + value + ";return pass(move(held));}";
        const result = check(text + good);
        assert.equal(result.kind(), Rejected, text);
        assert.equal(result.diagnostics().at(0).code(), "ORIGIN02", text);
    }
});

const view = `
class View {
    value: borrow<int8, x>;
    constructor(x: int8) { this.value = x; }
}
function app<T>(f: (v: owned<T>) => T, x: owned<T>): origins<T, x> {
    return f(move(x));
}`;

for (const callback of ["pass", "(v) => move(v)"]) {
    test("a live view passes through " + callback + " and a local view still cannot escape", () => {
        const head = view + "function pass(v: owned<View>): View { return move(v); }";
        const valid = head + `function ok(y: int8): View { return app(${callback}, new View(y)); }`;
        const result = check(valid + good);
        assert.equal(result.kind(), Accepted, valid);
        const program = result.program();
        const { use, child, item } = observe(program);
        const body = program.entry(use(item(3)).entry()).value().body();
        const call = use(child(child(body, 0), 0));
        const applied = program.type(program.entry(call.entry()).value().callableType()).value();
        const actual = applied.parameterType(0);
        assert.ok(actual.same(use(item(2)).callableType()));
        const signature = program.type(actual).value();
        assert.equal(signature.originCount(), 1);
        assert.equal(signature.originAccess(0), "Read");
        assert.equal(signature.originShape(0), "Leaf");
        assert.equal(signature.originInputDepth(0), 1);
        assert.equal(signature.originFieldCount(0), 1);
        assert.equal(program.declaration(signature.originField(0, 0)).value().name(), "value");
        const bad = valid.replace("return app", "let z: int8 = 2; return app").replace("new View(y)", "new View(z)");
        const issue = check(bad + good);
        assert.equal(issue.kind(), Rejected, bad);
        assert.equal(issue.diagnostics().at(0).code(), "ORIGIN02");
        assert.throws(() => issue.program());
    });
}

test("owned nested views keep every input path in field order after substitution", () => {
    const text = view + `
        class Pair {
            left: origins<View, a>; right: origins<View, b>;
            constructor(a: owned<View>, b: owned<View>) { this.left = move(a); this.right = move(b); }
        }
        class Box<T> {
            item: T;
            constructor(item: owned<T>) { this.item = move(item); }
        }
        function pass(v: owned<Box<Pair>>): Box<Pair> { return move(v); }
        function call(v: owned<Box<Pair>>): Box<Pair> { return app(pass, move(v)); }
    `;
    const result = check(text + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { child, item, use } = observe(program);
    const body = program.entry(use(item(5)).entry()).value().body();
    const call = use(child(child(body, 0), 0));
    const actual = program.type(program.entry(call.entry()).value().callableType()).value().parameterType(0);
    assert.ok(actual.same(use(item(4)).callableType()));
    const signature = program.type(actual).value();
    assert.equal(signature.originCount(), 2);
    for (const [i, side] of ["left", "right"].entries()) {
        assert.equal(signature.originInputDepth(i), 3);
        const names = Array.from({ length: signature.originFieldCount(i) }, (_, j) =>
            program.declaration(signature.originField(i, j)).value().name());
        assert.deepEqual(names, ["item", side, "value"]);
    }
});

test("a substituted callable environment is the written common origin, without a field projection", () => {
    const text = view + `
        type Reader = () => int8;
        function pass(v: owned<Reader>): Reader { return move(v); }
        function call(y: int8): Reader { return app(pass, (): int8 => y); }
    `;
    const result = check(text + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { child, item, use } = observe(program);
    const body = program.entry(use(item(4)).entry()).value().body();
    const call = use(child(child(body, 0), 0));
    const actual = program.type(program.entry(call.entry()).value().callableType()).value().parameterType(0);
    assert.ok(actual.same(use(item(3)).callableType()));
    const signature = program.type(actual).value();
    assert.equal(signature.originCount(), 1);
    assert.equal(signature.originShape(0), "Common");
    assert.equal(signature.originInputDepth(0), null);
    assert.equal(signature.originFieldCount(0), 0);
});
