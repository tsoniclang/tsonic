import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

const dim = "class Dim<N extends comptime<uint32>> implements ImplicitlyCopyable{}";

test("a suspended callable header contextualizes its operand before literal selection", () => {
    for (const slot of ["size", "4"]) {
        const text = "type Probe=Dim<result>;const result:uint32=read(4294967295+0);" + dim +
            "type Word<N extends comptime<uint32>>=uint32;function read(value:Word<" + slot +
            ">):uint32{return value;}const size=uint32(4);" + good;
        const result = check(text);
        assert.equal(result.kind(), Accepted);
        const { use, item } = observe(result.program());
        assert.equal(use(item(1)).constant().low(), 4294967295);
        const outside = check(text.replace("4294967295", "4294967296"));
        assert.equal(outside.kind(), Rejected);
        assert.equal(outside.diagnostics().at(0).code(), "NUM01");
        assert.equal(outside.diagnostics().at(0).span().start(), text.indexOf("4294967295"));
    }
});

test("a module value hides an alias only in a static slot", () => {
    const text = "type size=Dim<size>;const size:uint32=4;";
    const result = check(text + dim + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { item, use, child } = observe(program);
    const target = child(item(0), 1);
    const input = use(child(target, 1));
    assert.equal(input.kind(), "StaticArgument");
    assert.equal(input.declaration().same(use(item(1)).declaration()), true);
    const instance = program.type(use(target).type()).value();
    assert.equal(instance.typeArgument(0).same(input.type()), true);
    assert.equal(program.type(input.type()).value().staticLow(), 4);

    const ordinary = check(text + "class Dim<T>{}" + good);
    assert.equal(ordinary.kind(), Rejected);
    assert.equal(ordinary.diagnostics().count(), 1);
    const issue = ordinary.diagnostics().at(0);
    assert.equal(issue.code(), "BIND03");
    assert.equal(issue.span().start(), text.lastIndexOf("size>"));
    assert.equal(issue.related().at(0).span().start(), text.indexOf("size"));
});

test("declaration slots select their canonical overload for named and literal calls", () => {
    for (const slot of ["4", "four"]) {
        const text = dim + "const four:uint32=4;" +
            "function pick(value:Dim<" + slot + ">):int32{return 4;}function pick(value:Dim<5>):int32{return 5;}" +
            "function run():void{pick(new Dim<4>());pick(new Dim<four>());pick(new Dim<5>());}";
        const result = check(text + good);
        assert.equal(result.kind(), Accepted, text);
        const program = result.program();
        const { child, item, use } = observe(program);
        const body = program.entry(use(item(4)).entry()).value().body();
        for (const [index, target] of [2, 2, 3].entries()) {
            const call = use(child(child(body, index), 0));
            assert.equal(call.declaration().same(use(item(target)).declaration()), true);
        }
    }
});

test("named static signature duplicates report both overload names", () => {
    const duplicate = dim + "const four:uint32=4;" +
        "function pick(value:Dim<4>):int32{return 4;}function pick(value:Dim<four>):int32{return 5;}" + good;
    const rejected = check(duplicate);
    assert.equal(rejected.kind(), Rejected, duplicate);
    assert.equal(rejected.diagnostics().count(), 1);
    const issue = rejected.diagnostics().at(0);
    assert.equal(issue.code(), "BIND01");
    assert.equal(issue.span().start(), duplicate.lastIndexOf("pick"));
    assert.equal(issue.related().count(), 1);
    assert.equal(issue.related().at(0).span().start(), duplicate.indexOf("pick"));
});

test("the same named value binds storage, constructor and method result", () => {
    const text = dim + "const size:uint32=4;" +
        "class Field{dim:Dim<size>;constructor(dim:Dim<size>){this.dim=dim;}" +
        "read():Dim<4>{return this.dim;}}" +
        "function use():void{const field=new Field(new Dim<size>());const value:Dim<4>=field.read();}";
    assert.equal(check(text + good).kind(), Accepted);
    const crossed = check(text.replace("uint32=4", "uint32=5") + good);
    assert.equal(crossed.kind(), Rejected);
    assert.equal(crossed.diagnostics().count(), 1);
    const issue = crossed.diagnostics().at(0);
    assert.equal(issue.code(), "BODY02");
    assert.equal(issue.span().start(), text.lastIndexOf("this.dim"));
});

function source(claim: string, constant: string) {
    return `const extent: uint32 = ${constant};
interface Sized<N extends comptime<uint32>> {}
class Four implements Sized<${claim}> {}
function needs<T extends Sized<4>>(item: T): void {}
export function main(): void { needs(new Four()); }`;
}

test("a named extent supplies a nominal static claim and reaches the same consumer as a literal", () => {
    const literal = source("4", "4");
    assert.equal(check(literal).kind(), Accepted);
    const named = source("extent", "4");
    assert.equal(check(named).kind(), Accepted);
    const mismatch = source("extent", "5");
    const result = check(mismatch);
    assert.equal(result.kind(), Rejected);
    assert.throws(() => result.program());
    const diagnostic = result.diagnostics().at(0);
    assert.equal(diagnostic.code(), "BOUND01");
    assert.equal(diagnostic.span().start(), mismatch.indexOf("new Four()"));
    assert.equal(diagnostic.related().at(0).span().start(), mismatch.indexOf("Sized<4>"));
});

test("a header can suspend for a checked call whose body needs another header", () => {
    const text = "type Rows=Dim<extent>;const extent:uint32=comptime(width());" + dim +
        "function width():uint32{const board:Board|null=null;return 1;}" +
        "type Board=Dim<size>;const size:uint32=comptime(base());function base():uint32{return 4;}";
    const result = check(text + good);
    assert.equal(result.kind(), Accepted);
    const { item, use } = observe(result.program());
    assert.equal(use(item(1)).constant().low(), 1);
    assert.equal(use(item(5)).constant().low(), 4);

    const cyclic = text.replace("return 4;", "return extent;");
    const rejected = check(cyclic + good);
    assert.equal(rejected.kind(), Rejected);
    assert.throws(() => rejected.program());
    assert.equal(rejected.diagnostics().count(), 1);
    const diagnostic = rejected.diagnostics().at(0);
    assert.equal(diagnostic.code(), "CONST02");
    assert.equal(diagnostic.span().start(), cyclic.indexOf("extent:uint32"));
    const trail = diagnostic.related();
    assert.equal(trail.count(), 5);
    assert.equal(trail.at(0).span().start(), cyclic.indexOf("width()"));
    assert.equal(trail.at(1).span().start(), cyclic.indexOf("Board|null"));
    assert.equal(trail.at(2).span().start(), cyclic.indexOf("size>"));
    assert.equal(trail.at(3).span().start(), cyclic.indexOf("base()"));
    assert.equal(trail.at(4).span().start(), cyclic.lastIndexOf("extent"));
});

test("required generic calls bind interface methods even in untaken code before header closure", () => {
    const declarations = "interface Sized{size():uint32;}class Four implements Sized{size():uint32{return 4;}}" +
        "function make<T>():T{return make<T>();}" +
        "function extent<T extends Sized>():uint32{if(false){const item=make<T>();return item.size();}return 4;}" +
        "const count:uint32=comptime(extent<Four>());";
    for (const suffix of ["", dim + "type Board=Dim<count>;"]) {
        const result = check(declarations + suffix + good);
        assert.equal(result.kind(), Accepted);
        const { item, use } = observe(result.program());
        assert.equal(use(item(4)).constant().low(), 4);
    }
    const crossed = check(declarations.replace("size():uint32{", "size():int32{") + dim + "type Board=Dim<count>;" + good);
    assert.equal(crossed.kind(), Rejected);
    assert.equal(crossed.diagnostics().at(0).code(), "IMPL02");
});

test("a failed declaration input does not hide unrelated faults and body errors", () => {
    const result = check("const size:int32=4;" + dim +
        "type Bad=Dim<size>;const broken:int32=1/0;function unrelated():int32{return true;}" + good);
    assert.equal(result.kind(), Rejected);
    const errors = result.diagnostics();
    assert.equal(errors.count(), 3);
    assert.equal(errors.at(0).code(), "KIND03");
    assert.equal(errors.at(1).code(), "CONST04");
    assert.equal(errors.at(2).code(), "BODY02");
});
