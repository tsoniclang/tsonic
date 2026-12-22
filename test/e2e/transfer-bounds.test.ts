import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, Limited, ProjectLimits, ProjectRoot, Rejected, SourceProject } from "../reader/client.mjs";
import { evaluation, check, generous, good, observe, root, source } from "../fixtures/consumer.ts";

function reject(text: string, code: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Rejected, text);
    assert.throws(() => result.program());
    const cause = result.diagnostics().at(0);
    assert.equal(cause.code(), code, text);
    return cause;
}

const declarations = `class Pixel implements ImplicitlyCopyable{}
    class Image implements Copyable{}
    class Camera{}
    class Box<T extends Copyable> implements Copyable{
        field:T;
        constructor(value:T){this.field=copy(value);}
    }
    type Token<T extends ImplicitlyCopyable>=boolean;`;

test("an unused generic body gets only the permissions of its actual parameter", () => {
    const declared = "function clone<T extends Copyable>(value:T):T{return copy(value);}";
    const implicit = "function identity<T extends ImplicitlyCopyable>(value:T):T{return value;}";
    const result = check(declared + implicit + good);
    const program = result.program();
    const { child, use, item } = observe(program);
    for (const [index, capability] of ["Copyable", "ImplicitlyCopyable"].entries()) {
        const binder = child(child(item(index), 1), 0);
        const variable = program.type(use(binder).type()).value();
        assert.equal(variable.variableCapability(), capability);
        const head = use(child(binder, 1));
        assert.equal(head.kind(), "TypeHead");
        const proof = head.core();
        assert.ok(proof);
        assert.equal(program.core(proof).value().name(), capability);
        const value = child(child(child(item(index), 4), 0), 0);
        assert.equal(use(value).kind(), index === 0 ? "ExplicitCopy" : "ParameterCopy");
    }
    reject(implicit.replace("ImplicitlyCopyable", "Copyable"), "BODY04");
    reject(declared.replace("Copyable", "Movable"), "CAP04");
    reject("class Copyable{}" + declared, "KIND01");
    reject("class Other<T> implements Copyable{v:T;constructor(v:T){this.v=copy(v);}}", "CAP03");
});

test("the strongest resolved transfer constraint wins independently of order or spelling", () => {
    for (const bounds of ["Implicit & Explicit & Movable", "Movable & Explicit & Implicit"]) {
        const text = 'import type {ImplicitlyCopyable as Implicit,Copyable as Explicit,Movable} from "tsonic/core";' +
            "function identity<T extends " + bounds + ">(item:T):T{return item;}" + good;
        const program = checkSource(new SourceProject(ProjectRoot.application(root()), [source(text)], [], generous, false)).program();
        const { child, item, use, unit } = observe(program);
        const binder = child(child(item(1), 1), 0);
        assert.equal(unit.node(binder).value().children().count(), 4);
        assert.equal(program.type(use(binder).type()).value().variableCapability(), "ImplicitlyCopyable");
    }
    reject("type Bad<P extends Copyable & Copyable>=P;", "BIND01");
    reject("type Bad<P extends typefn<1> & Movable>=boolean;", "KIND01");
    reject("type Bad<P extends Movable & typefn<1>>=boolean;", "KIND01");
    reject("type Bad<P extends Copyable<boolean>>=boolean;", "KIND01");
    reject("type Narrow<T extends Copyable>=T;type Apply<F extends typefn<1>>=F<boolean>;type Bad=Apply<Narrow>;", "KIND02");
});

test("check all applications, including explicit construction, discarded arguments and declaration permutations", () => {
    const permitted = "type Good=Token<Pixel|int64>;type Good2=Box<Image>;type Forward<T extends ImplicitlyCopyable>=Box<T>;" +
        "function make(img:Image):void{new Box<Image>(img);}";
    for (const text of [declarations + permitted, permitted + declarations]) assert.equal(check(text + good).kind(), Accepted);
    for (const application of [
        "type Fail=Token<Image>;",
        "type Fail=Token<Pixel|Image>;",
        "type Fail=Box<Camera>;",
        "function fail(cam:Camera):void{new Box<Camera>(cam);}",
        "type Forward<T extends Movable>=Box<T>;",
        "type Forward<T>=Box<T>;",
    ]) {
        for (const text of [declarations + application, application + declarations]) {
            const cause = reject(text, "BOUND01");
            assert.equal(cause.related().at(0).span().start(),
                text.indexOf(application.includes("Token") ? "T extends ImplicitlyCopyable" : "T extends Copyable"));
        }
    }
});

test("a required value propagates before aliases erase it, even through a late generic class use", () => {
    for (const constrained of ["type Bound<T extends Movable>=int32;", "class Bound<T extends Movable>{}"]) {
        const forward = "type Next<U>=Bound<U>;type Leak=Next<void>;";
        reject(constrained + forward, "SIG01");
        reject(forward + constrained, "SIG01");
        reject(constrained + "type Leak=Bound<void>;", "BOUND01");
    }
    reject("class Bound<T extends Movable>{}class Next<U>{bind():void{new Bound<U>();}}type Leak=Next<void>;", "SIG01");
});

test("generic requirements cannot gain a new caller obligation in the implementation", () => {
    const discard = "interface Reader{use<T extends Copyable>(value:T):void;}" +
        "class Read implements Reader{use<U extends Copyable>(value:U):void{copy(value);}}";
    reject(discard, "FINISH02");
    const requirement = "interface Reader{use<T extends Copyable>(value:T):origins<T,value>;}";
    const implementation = "class Read implements Reader{use<U extends Copyable>(value:U):origins<U,value>{return copy(value);}}";
    assert.equal(check(requirement + implementation + good).kind(), Accepted);
    assert.equal(check(requirement + "class Read implements Reader{use<U>(input:U):origins<U,input>{while(true){}}}" + good).kind(), Accepted);
    reject(requirement.replace(" extends Copyable", "") + implementation, "IMPL02");
    reject(requirement + implementation.replace("Copyable", "ImplicitlyCopyable"), "IMPL02");
});

test("no cut through constrained applications can publish a partially validated owner", () => {
    const text = declarations + "type With<T extends Copyable>=Box<T>;type Valid=With<Pixel|Image>;" + good;
    let conformance = false;
    for (let work = 0; work <= 4000; work += 1) {
        const result = check(text, new ProjectLimits(1, text.length, 400, 10, 150, work, 0xffff_ffff, evaluation));
        if (result.kind() === Accepted) {
            assert.equal(conformance, true);
            return;
        }
        assert.equal(result.kind(), Limited);
        conformance ||= result.limit().site().operation() === "conformance";
        assert.throws(() => result.program());
    }
    assert.fail("missing successful check");
});
