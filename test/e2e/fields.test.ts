import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, type CheckedProgram, Limited, ModuleKey, type NodeRef,
    ProjectLimits, ProjectRoot, Rejected, SourceInput, SourceProject } from "@tsonic/host";
import { check, generous, good, root, source } from "../fixtures/consumer.ts";

function observe(program: CheckedProgram) {
    const unit = program.source(program.root().module()).value();
    const child = (node: NodeRef, index: number) => unit.node(node).value().children().at(index);
    const use = (node: NodeRef) => {
        const contexts = program.contexts(node).value();
        assert.equal(contexts.count(), 1);
        return program.use(node, contexts.at(0)).value();
    };
    const item = (index: number) => child(unit.root(), index);
    return { unit, child, use, item };
}

const pixel = "class Pixel { red: int32; constructor(red: int32) { this.red = red; } }";

test("constructor body, declaration and selected initializer agree on the actual field path and parameter", () => {
    const result = check(pixel + "function channel(p:Pixel):int32 { return p.red; }" +
        "export function main():void {channel(new Pixel(32));}");
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { child, use, item } = observe(program);
    const definition = item(0);
    const field = use(child(definition, 1));
    const initializer = use(child(definition, 2));
    assert.equal(field.kind(), "Field");
    assert.equal(initializer.kind(), "Constructor");
    const declaration = program.declaration(field.declaration()).value();
    assert.equal(declaration.containingDeclaration()?.same(use(definition).declaration()), true);
    assert.equal(declaration.name(), "red");
    assert.equal(declaration.isPrivate(), false);
    assert.equal(declaration.isReadonlyField(), false);
    assert.equal(declaration.declaredType().same(field.type()), true);
    assert.equal(program.entries().count(), 3);
    const body = program.entry(initializer.entry()).value();
    assert.equal(body.declaration().same(initializer.declaration()), true);
    assert.equal(program.type(body.resultType()).value().kind(), "Void");
    const assignment = use(child(child(body.body(), 0), 0));
    const destination = use(child(assignment.node(), 0));
    const selector = use(child(destination.node(), 1));
    const value = use(child(assignment.node(), 1));
    assert.equal(assignment.kind(), "InitializeField");
    assert.equal(destination.kind(), "FieldPlace");
    assert.equal(selector.kind(), "FieldName");
    for (const operation of [assignment, destination, selector]) {
        assert.equal(operation.declaration().same(field.declaration()), true);
        assert.equal(operation.context().same(body.context()), true);
    }
    assert.equal(program.type(assignment.type()).value().kind(), "Void");
    assert.equal(value.kind(), "ParameterCopy");
    assert.equal(value.type().same(selector.type()), true);
    assert.equal(value.parameterPosition(), 0);
    assert.equal(program.use(field.node(), body.context()).issue().code(), "REF04");
    const getter = program.entry(program.entries().at(1)).value();
    const read = use(child(child(getter.body(), 0), 0));
    assert.equal(read.kind(), "FieldCopy");
    assert.equal(read.declaration().same(field.declaration()), true);
    const main = program.entry(program.root().entry()).value();
    const call = use(child(child(main.body(), 0), 0));
    const creation = use(call.argumentAt(0));
    assert.equal(creation.kind(), "Construct");
    assert.equal(creation.declaration().same(use(definition).declaration()), true);
    assert.equal(creation.initializer()?.same(initializer.declaration()), true);
    assert.equal(creation.entry().same(initializer.entry()), true);
    assert.equal(creation.callableType().same(body.callableType()), true);
    assert.equal(use(creation.argumentAt(0)).type().same(field.type()), true);
    assert.equal(use(creation.argumentAt(0)).literalLow(), 32);
});

test("constructor can precede storage, and initialized fields may supply reads for later writes", () => {
    const text = "class State { public constructor(x:uint8){this.first=x;this.second=this.first;this.first=1;}" +
        "public first:uint8; private readonly second:uint8; } export function main():void {new State(255);}";
    const program = check(text).program();
    const { child, item, use } = observe(program);
    const field = use(child(item(0), 3));
    const declared = program.declaration(field.declaration()).value();
    assert.equal(declared.isPrivate(), true);
    assert.equal(declared.isReadonlyField(), true);
    const init = program.entry(use(child(item(0), 1)).entry()).value();
    const assignment = (position: number) => use(child(child(init.body(), position), 0));
    assert.equal(assignment(1).declaration().same(field.declaration()), true);
    assert.equal(assignment(2).kind(), "ReplaceField");
    assert.equal(use(child(assignment(1).node(), 1)).kind(), "FieldCopy");
    assert.equal(program.type(use(child(assignment(2).node(), 1)).type()).value().kind(), "UInt8");
});

test("constructor and field namespace is not a module; accesses follow exact declaration across modules", () => {
    const file = new SourceInput(new ModuleKey("app", "types"), "types.ts", "types.ts",
        new TextEncoder().encode("export class A {name:string; constructor(n:string){this.name=n;}}"));
    const text = 'import {A as Label} from "./types.js"; function name(a:Label):string {return a.name;}' +
        'export function main():void { name(new Label("a")); }';
    const program = checkSource(new SourceProject(ProjectRoot.application(root()), [source(text), file], [], generous)).program();
    const { child, use, item } = observe(program);
    const entry = program.entry(use(item(1)).entry()).value();
    const read = use(child(child(entry.body(), 0), 0));
    const owner = program.declaration(read.declaration()).value();
    const link = program.link(child(item(0), 0)).value();
    assert.equal(owner.module().same(link.source()), true);
    assert.equal(owner.containingDeclaration()?.same(link.valueAt(0)), true);
    assert.equal(owner.name(), "name");
    assert.equal(owner.exported(), false);
});

test("constructor completion, read authority, visibility and value requirements are independent checks", () => {
    const cases: [string, string][] = [
        ["class A {x:boolean;}", "FIELD01"],
        ["class A {x:boolean; constructor(){} }", "FIELD01"],
        ["class A {x:boolean; constructor(){return; this.x=true;} }", "FIELD01"],
        ["class A {x:boolean; constructor(){this.x=this.x;} }", "FIELD05"],
        ["class A {x:boolean; constructor(){this.y=true;} }", "FIELD04"],
        ["class A {readonly x:boolean; constructor(){this.x=true;this.x=false;} }", "FIELD06"],
        ["class A {x:boolean; constructor(){this.x='a';} }", "BODY02"],
        ["class A {private constructor(){}} function f():void {new A();}", "FIELD02"],
        ["class A {private x:boolean; constructor(){this.x=true;}} function f(a:A):boolean{return a.x;}", "FIELD02"],
        ["class A {constructor(){this;}}", "FIELD03"],
        ["class A {constructor(){} constructor(){} }", "BIND01"],
        ["class A {x:string;x:string; constructor(){this.x='a';}}", "BIND01"],
        [pixel + "function f(p:Pixel):void {p.red=2;}", "FIELD06"],
        [pixel + "function f():void {new Pixel();}", "CALL02"],
        [pixel + "function f():void {new Pixel(false);}", "CALL03"],
        [pixel + "function f(p:Pixel):int32 {return p.green;}", "FIELD04"],
    ];
    for (const [input, code] of cases) {
        const result = check(input + good);
        assert.equal(result.kind(), Rejected, input);
        const errors = result.diagnostics();
        const codes = Array.from({ length: errors.count() }, (_, index) => errors.at(index).code());
        assert.ok(codes.some(actual => actual === code), input + ": " + codes.join(", "));
    }
});

test("an explicitly instantiated generic initializer consumes the selected signature without a fictitious entry", () => {
    const text = "class Label<T>{value:int32; constructor(value:int32, tag:T){this.value=value;}}" +
        "function f(x:Label<string>):int32{return x.value;}export function main():void{f(new Label<string>(7,'x'));}";
    const program = check(text).program();
    const { child, use, item } = observe(program);
    const template = use(child(item(0), 3));
    assert.equal(template.kind(), "ConstructorTemplate");
    assert.throws(() => template.entry());
    assert.equal(program.entries().count(), 2);
    const main = program.entry(program.root().entry()).value();
    const create = use(use(child(child(main.body(), 0), 0)).argumentAt(0));
    assert.equal(create.initializer()?.same(template.declaration()), true);
    const selected = program.type(create.callableType()).value();
    assert.equal(program.type(selected.parameterType(1)).value().kind(), "String");
    assert.throws(() => create.entry());
    assert.equal(check(text.replace("7,'x'", "7,true")).diagnostics().at(0).code(), "CALL03");
});

test("schema recursion is distinct from deep finite decomposition and identity edges", () => {
    const bottom = "function fail():never {return fail();}";
    const box = "class Box<T>{item:T; constructor(){this.item=fail();}}";
    const value = "class Point {}";
    const def = (name: string, field: string) => "class " + name + "{item:" + field + "; constructor(){this.item=fail();}}";
    for (const recursive of [def("Bad", "Bad"), def("Bad", "Bad | null"), def("Bad<T>", "Bad<Box<T>>"),
        def("Bad", "Box<Bad>"), def("Bad", "Other") + def("Other", "Bad"), "type X = Bad;" + def("Bad", "X")]) {
        const issue = check(bottom + box + recursive + good).diagnostics().at(0);
        assert.equal(issue.code(), "SIG06", recursive);
        assert.equal(issue.related().count(), 1);
    }
    for (const valid of [def("Finite", "Box<Box<Point>>"), def("Deferred", "()=>Deferred"),
        "class Ignore<T>{}" + def("Phantom", "Ignore<Phantom>"), "@reference " + def("Link", "Link | null"),
        def("First", "Link") + "@reference " + def("Link", "First")]) {
        const result = check(bottom + box + value + valid + good);
        assert.equal(result.kind(), Accepted, valid);
    }
    const text = bottom + box + value + def("Deep", "Box<".repeat(512) + "Point" + ">".repeat(512)) + good;
    assert.equal(check(text).kind(), Accepted);
    assert.equal(check(text, new ProjectLimits(1, text.length, 10000, 1000, 1024, 10)).kind(), Limited);
});

test("void cannot reach a field through forward or erased aliases", () => {
    const fields = "class Box<T>{value:T;constructor(){this.value=fail();}}function fail():never{return fail();}";
    for (const invalid of ["type Fail = Box<void>;", "type A<T> = Box<T>; type Fail = A<void>;",
        "type Erase<T> = boolean; type Fail = Erase<Box<void>>;", "function make():void{new Box<void>();}"]) {
        const result = check(invalid + fields + good);
        assert.equal(result.kind(), Rejected, invalid);
        assert.equal(result.diagnostics().at(0).code(), "SIG05", invalid);
    }
});
