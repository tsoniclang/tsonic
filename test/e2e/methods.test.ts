import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, ModuleKey, ProjectRoot, Rejected, SourceInput, SourceProject } from "../reader/client.mjs";
import { check, generous, good, observe, root, source } from "../fixtures/consumer.ts";

const counter = `class Counter {
    private value:int32;
    constructor(x:int32){this.value=x;}
    private read(this:Counter, extra:int32):int32{return this.value+extra;}
    public valueOf():int32{return ((this.read))(2);}
    static build(x:int32):Counter{return new Counter(x);}
}`;

test("the selected method has one receiver, not a hidden positional argument or a function value", () => {
    const program = check(counter + "export function main():void{Counter.build(3).valueOf();}").program();
    const { use, item, child } = observe(program);
    const read = child(item(0), 3);
    const valueOf = use(child(item(0), 4));
    const factory = use(child(item(0), 5));
    assert.equal(use(read).kind(), "Method");
    assert.equal(use(child(read, 2)).kind(), "ReceiverParameter");
    assert.equal(use(child(child(read, 2), 0)).kind(), "ReceiverName");
    assert.equal(use(child(read, 2)).type().same(use(item(0)).type()), true);
    const signature = program.type(use(read).callableType()).value();
    assert.equal(signature.parameterCount(), 1);
    const outer = program.entry(valueOf.entry()).value();
    const direct = use(child(child(outer.body(), 0), 0));
    assert.equal(direct.kind(), "MethodCall");
    assert.equal(direct.argumentCount(), 1);
    assert.equal(direct.declaration().same(use(read).declaration()), true);
    assert.equal(direct.entry().same(use(read).entry()), true);
    assert.equal(direct.callableType().same(use(read).callableType()), true);
    assert.equal(use(direct.argumentAt(0)).type().same(signature.parameterType(0)), true);
    const target = use(child(child(direct.callee(), 0), 0));
    const name = use(child(target.node(), 1));
    assert.equal(target.kind(), "MethodTarget");
    assert.equal(name.kind(), "MethodName");
    assert.equal(name.receiver()?.same(child(target.node(), 0)), true);
    assert.equal(name.declaration().same(direct.declaration()), true);
    assert.equal(direct.receiver()?.same(child(target.node(), 0)), true);
    assert.equal(use(child(target.node(), 0)).kind(), "Receiver");
    const main = program.entry(program.root().entry()).value();
    const call = use(child(child(main.body(), 0), 0));
    assert.equal(call.entry().same(valueOf.entry()), true);
    assert.equal(call.argumentCount(), 0);
    const make = use(child(call.callee(), 0));
    assert.equal(call.receiver()?.same(make.node()), true);
    assert.equal(make.kind(), "MethodCall");
    assert.equal(make.receiver(), null);
    assert.equal(factory.kind(), "StaticMethod");
    assert.equal(make.entry().same(factory.entry()), true);
    assert.equal(make.argumentCount(), 1);
    assert.equal(use(child(make.callee(), 0)).kind(), "ClassQualifier");
    assert.throws(() => factory.receiver());
});

test("instance formals substitute the class parameter, not a sibling method's shadow or a static binder", () => {
    const box = `class Box<T> {
        shadow<T>(v:T):void{}
        same(this:Box<T>, v:T):void{}
        static same(v:string):void{}
    }`;
    const via = "function via(b:Box<boolean>):void{(b).same(true);(Box).same('x');}";
    const program = check(box + via + good).program();
    const { use, item, child } = observe(program);
    const body = program.entry(use(item(1)).entry()).value().body();
    const local = use(child(child(body, 0), 0));
    const shared = use(child(child(body, 1), 0));
    const method = child(item(0), 3);
    const contexts = program.contexts(method).value();
    assert.equal(contexts.count(), 2);
    const template = program.use(method, contexts.at(0)).value();
    const concrete = use(child(item(0), 4));
    assert.equal(local.kind(), "MethodCall");
    assert.equal(template.kind(), "MethodTemplate");
    assert.equal(local.declaration().same(template.declaration()), true);
    assert.throws(() => template.entry());
    const instance = program.entry(local.entry()).value();
    assert.equal(instance.context().same(contexts.at(1)), true);
    assert.equal(instance.callableType().same(local.callableType()), true);
    assert.equal(use(local.callee()).entry().same(local.entry()), true);
    assert.equal(local.receiver()?.same(child(local.callee(), 0)), true);
    const applied = program.type(local.callableType()).value();
    assert.equal(program.type(applied.parameterType(0)).value().kind(), "Boolean");
    assert.equal(concrete.kind(), "StaticMethod");
    assert.equal(shared.entry().same(concrete.entry()), true);
    assert.equal(shared.receiver(), null);
    assert.equal(check(box + via.replace("same(true)", "same('x')") + good).diagnostics().at(0).code(), "CALL03");
});

test("an ordinary callable field remains a value call and a method may observe a fully initialized receiver", () => {
    const text = `class Holder {
        step: () => void;
        constructor(){this.step=next; (this).run();}
        run():void{this.step();}
    } function next():void{}`;
    const program = check(text + good).program();
    const { item, child, use } = observe(program);
    const body = program.entry(use(child(item(0), 3)).entry()).value().body();
    const call = use(child(child(body, 0), 0));
    assert.equal(call.kind(), "ValueCall");
    assert.equal(use(call.callee()).kind(), "FieldRead");
    assert.throws(() => call.receiver());
});

test("method selection cannot escape visibility, receiver readiness, declaration identity or a read loan", () => {
    const cases = [
        [counter + "function f(c:Counter):void{c.read(1);}", "FIELD02"],
        [counter + "function f(c:Counter):void{c.valueOf;}", "BODY05"],
        [counter + "function f(c:Counter):void{c.build(1);}", "FIELD04"],
        [counter + "function f():void{Counter.valueOf();}", "FIELD04"],
        [counter + "function f(c:Counter):void{c.valueOf(true);}", "CALL02"],
        [counter + "function f():void{Counter.build(false);}", "CALL03"],
        ["class A{} class B{use(this:A):void{}}", "SIG07"],
        ["class A<T>{use(this:A<string>):void{}}", "SIG07"],
        ["class A{use():void{}use():void{}}", "BIND01"],
        ["class A{static use():void{this;}}", "FIELD03"],
        ["class A<T>{static use(x:T):void{}}", "BIND02"],
        ["class A{x:boolean;constructor(){this.f();this.x=true;} f():void{}}", "FIELD03"],
        ["class A{x:boolean;constructor(){this.x=true;} f():void{this.x=false;}}", "FIELD06"],
        ["class A{x:boolean;constructor(){(this).f();this.x=true;} f():void{}}", "FIELD03"],
    ] as const;
    for (const [text, code] of cases) {
        const result = check(text + good);
        assert.equal(result.kind(), Rejected, text);
        assert.equal(result.diagnostics().at(0).code(), code, text);
    }
});

test("named static operations require a value import even when a receiver annotation is visible", () => {
    const key = new ModuleKey("app", "model");
    const other = new SourceInput(key, "model.ts", "model.ts", new TextEncoder().encode("export " + counter));
    const text = 'import {Counter as Meter} from "./model.js";' +
        "function f(m:Meter):void{m.valueOf();Meter.build(1);}" + good;
    const checked = (input: string) => checkSource(new SourceProject(ProjectRoot.application(root()), [source(input), other], [], generous));
    assert.equal(checked(text).kind(), Accepted);
    assert.equal(checked(text.replace("import ", "import type ")).diagnostics().at(0).code(), "LINK06");
});
