import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, Limited, ModuleKey, ProjectLimits, ProjectRoot, Rejected, SourceInput, SourceProject } from "../reader/client.mjs";
import { evaluation, check, generous, good, observe, root, source } from "../fixtures/consumer.ts";

const example = `interface Drawable {draw():int32;}
interface Resizable {resize(this:mut<this>,size:uint32):void;}
function resizeAndDraw<T extends Drawable & Resizable>(item:mut<T>):int32 {
    item.resize(4);
    return item.draw();
}`;

function refuse(text: string, code: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Rejected, text);
    assert.throws(() => result.program());
    const first = result.diagnostics().at(0);
    assert.equal(first.code(), code, text);
    return first;
}

test("resizeAndDraw binds both method requirements under the declared intersection before any instantiation", () => {
    const program = check(example + good).program();
    const { use, item, child } = observe(program);
    const fn = item(2);
    const body = child(fn, 4);
    const binder = child(child(fn, 1), 0);
    assert.equal(program.entries().count(), 1);
    for (const position of [0, 1]) {
        const site = child(child(body, position), 0);
        const call = use(site);
        const requirement = use(child(item(1 - position), 1));
        const bound = child(binder, 2 - position);
        const callee = use(call.callee());
        const name = use(child(call.callee(), 1));
        assert.equal(call.kind(), "MethodCall");
        assert.equal(call.receiverAccess(), position === 0 ? "Mut" : "Read");
        assert.equal(call.argumentCount(), 1 - position);
        assert.equal(use(bound).declaration().same(use(item(1 - position)).declaration()), true);
        assert.equal(requirement.kind(), "Requirement");
        for (const selected of [call, callee, name]) {
            assert.equal(selected.requirementHead()?.same(bound), true);
            assert.equal(selected.declaration().same(requirement.declaration()), true);
            assert.equal(selected.receiver()?.same(child(call.callee(), 0)), true);
            assert.throws(() => selected.entry());
        }
        if (position === 0) assert.equal(program.type(use(call.argumentAt(0)).type()).value().kind(), "UInt32");
    }
    refuse(example.replace("item:mut<T>", "item:T"), "ACCESS01");
    refuse(example.replace(" & Resizable", ""), "FIELD04");
    refuse(example.replace("draw();", "extra();"), "FIELD04");
    refuse(example.replace("resize(4)", "resize(true)"), "CALL03");
    const uncalled = refuse(example.replace("item.draw()", "item.draw"), "BODY05");
    assert.equal(uncalled.related().at(0).span().start(), example.indexOf("draw()"));
});

test("project the requirement's own arguments and self, preserving access and avoiding receiver aliasing", () => {
    const declarations = "interface Change<V>{patch(this:mut<this>,prior:V,other:this):origins<V,prior>;}";
    const text = declarations + "function update<T extends Change<int32>>(a:mut<T>,b:T):int32{return a.patch(1,b);}";
    const program = check(text + good).program();
    const { child, item, use } = observe(program);
    const fn = item(1);
    const binder = child(child(fn, 1), 0);
    const application = child(binder, 1);
    const call = use(child(child(child(fn, 5), 0), 0));
    const signature = program.type(call.callableType()).value();
    assert.equal(call.requirementHead()?.same(child(application, 0)), true);
    assert.equal(use(application).kind(), "ConstraintApplication");
    assert.equal(signature.parameterType(0).same(use(child(application, 1)).type()), true);
    assert.equal(signature.parameterType(1).same(use(binder).type()), true);
    assert.equal(signature.parameterType(0).same(signature.resultType()), true);
    refuse(text.replace("patch(1,b)", "patch(1,a)"), "ACCESS03");
    refuse(text.replace("patch(1,b)", "patch(1,2)"), "CALL03");
    const grant = "interface Take<T>{use(v:mut<T>,w:T):void;}function f<T extends Take<uint32>>(o:T,x:mut<uint32>):void{o.use(x,x);}";
    refuse(grant, "ACCESS03");
    assert.equal(check(grant.replace("use(x,x)", "use(x,2)") + good).kind(), Accepted);
});

test("select across bounds by arguments, never result, receiver permission or declaration order", () => {
    const declarations = "interface A{f(x:int32):int32;}interface B{f(x:boolean):boolean;}";
    const test = "function choose<T extends A & B>(item:T):boolean{return (item.f)(true);}";
    for (const body of [test, test.replace("A & B", "B & A")]) {
        const program = check(declarations + body + good).program();
        const { child, use, item } = observe(program);
        const selected = use(child(child(child(item(2), 4), 0), 0));
        assert.equal(selected.declaration().same(use(child(item(1), 1)).declaration()), true);
        assert.equal(selected.requirementHead()?.same(child(child(child(item(2), 1), 0), body === test ? 2 : 1)), true);
    }
    refuse(declarations.replace("x:int32", "x:boolean") + test, "CALL04");
    refuse(declarations.replace("f(x:int32", "f(this:mut<this>,x:boolean") + test, "CALL04");
    const common = "interface A<U>{f():boolean;}function test<T extends A<int32>&A<boolean>>(v:T):boolean{return v.f();}";
    assert.equal(check(common + good).kind(), Accepted);
    refuse(common.replace("f():boolean", "f():U"), "CALL04");
});

const families = `interface I<X>{}interface Show{show():int32;}
    class Good<T> implements I<T>,Show{show():int32{return 2;}}
    class Fake{show():int32{return 2;}}
    class A<T extends I<string> & Show>{}`;

test("an application checks every exact declared contract even when both the alias result and the interface are empty", () => {
    const allowed = "type Yep=A<Good<string>>;type Via<R extends Show & I<string>>=A<R>;";
    for (const order of [families + allowed, allowed + families]) assert.equal(check(order + good).kind(), Accepted);
    for (const bad of [
        "type Bad=A<Good<boolean>>;", "type Bad=A<Fake>;", "function f():void{new A<Good<int32>>();}",
        "type Forward<R extends I<string>>=A<R>;", "type Drop<T extends Show>=boolean;type Bad=Drop<Fake>;",
        "interface Ref<T extends Show>{} class Bad implements Ref<Fake>{}",
    ]) refuse(families + bad, "BOUND01");
    const wrong = refuse(families + "type Failed=A<Good<boolean>>;", "BOUND01");
    assert.equal(wrong.related().at(0).span().start(), families.indexOf("I<string>"));
    refuse(families + "type Repeated<T extends I<T> & I<T>>=T;", "BIND01");
    refuse(families + "type Bad<T extends I>=T;", "SIG03");
    const wrongKind = families + "type Bad<T extends I<1>>=T;";
    assert.equal(refuse(wrongKind, "KIND03").span().start(), wrongKind.indexOf("1>"));
});

test("recursive and dependent bounds use the full vector and earlier claims without asking a body", () => {
    const declarations = "interface I<X>{} interface R<X extends I<X>>{} " +
        "class Good implements I<Good>,R<Good>{} class Bad implements I<Good>{}";
    const forward = "type Check<T extends I<U>,U>=T;";
    const valid = "type Success=Check<Good,Good>;type Also=Check<Bad,Good>;";
    assert.equal(check(valid + forward + declarations + good).kind(), Accepted);
    refuse(forward + declarations + "type Failure=Check<Bad,Bad>;", "BOUND01");
    refuse(declarations.replace("R<Good>", "R<Bad>"), "BOUND01");
    const method = "interface P<T>{take<X extends I<T>>(v:X):void;}" +
        "class Q implements P<string>{take<Y extends I<string>>(w:Y):void{}}";
    assert.equal(check(declarations + method + good).kind(), Accepted);
    refuse(declarations + method.replace("I<string>", "I<int32>"), "IMPL02");
    refuse(declarations + method.replace(" extends I<T>", ""), "IMPL02");
    assert.equal(check(declarations + method.replace(" extends I<string>", "") + good).kind(), Accepted);
    const self = "interface Owner{take<X extends I<this>>(v:X):void;}" +
        "class Live implements Owner{take<Y extends I<Live>>(w:Y):void{}}";
    assert.equal(check(declarations + self + good).kind(), Accepted);
});

test("wildcards in a nominal pattern compare only fixed arguments of dependent requirements", () => {
    const declarations = "interface I<X>{}class Good implements I<string>{}class Bad{}" +
        "class Box<T extends I<U>,U>{}class Inner<X>{}class Nested implements I<Inner<int32>>{}";
    const testPattern = "function matches(x:Box<Good,string>):boolean{return is<Box<Good,_>>(x);}";
    assert.equal(check(declarations + testPattern + good).kind(), Accepted);
    assert.equal(check(declarations + testPattern.replace("Good,_", "Nested,Inner<_>") + good).kind(), Accepted);
    refuse(declarations + testPattern.replace("Good,_", "Bad,_"), "BOUND01");
    refuse(declarations + testPattern.replace("Good,_", "Good,Inner<_>"), "BOUND01");
    refuse(declarations + testPattern.replace("Good,_", "Good,int32"), "BOUND01");
});

test("a renamed contract from another module keeps its declaration, not a local lookalike", () => {
    const library = new SourceInput(new ModuleKey("app", "library"), "library.ts", "src/library.ts",
        new TextEncoder().encode("export interface Show {show():int32;}"));
    const text = 'import type {Show as Foreign} from "./library.js";interface Show{show():int32;}' +
        'class Pixel implements Foreign{show():int32{return 3;}}type Only<T extends Foreign>=T;type Ok=Only<Pixel>;' +
        'function show<T extends Foreign>(x:T):int32{return x.show();}' + good;
    const run = (entry: string) => checkSource(new SourceProject(ProjectRoot.application(root()), [library, source(entry)], [], generous));
    assert.equal(run(text).kind(), Accepted);
    assert.equal(run(text.replace("implements Foreign", "implements Show")).diagnostics().at(0).code(), "BOUND01");
});

test("every restricted step through a bound claim, method selection and grant withholds publication", () => {
    const text = example + families + "type Yep=A<Good<string>>;" + good;
    const steps = new Set<string>();
    for (let work = 0; work <= 5000; work += 1) {
        const result = check(text, new ProjectLimits(1, text.length, 600, 10, 150, work, 0xffff_ffff, evaluation));
        if (result.kind() === Accepted) {
            for (const step of ["conformance", "substitution", "candidate", "access", "publication"]) {
                assert.equal(steps.has(step), true, step);
            }
            return;
        }
        assert.equal(result.kind(), Limited);
        steps.add(result.limit().site().operation());
        assert.throws(() => result.program());
    }
    assert.fail("missing successful check");
});
