import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, Rejected } from "../reader/client.mjs";
import { check, evaluation, good, observe } from "../fixtures/consumer.ts";

const collections = 'import {FixedArray,Fin} from "tsonic/collections";';

function accepted(text: string) {
    const result = check(collections + text + good);
    assert.equal(result.kind(), Accepted, text);
    return result.program();
}

function refused(body: string, code: string) {
    const result = check(collections + body + good);
    assert.equal(result.kind(), Rejected, body);
    assert.throws(() => result.program());
    const issue = result.diagnostics().at(0);
    assert.equal(issue.code(), code, body);
    return issue;
}

test("empty and zero-filled fixed arrays use only their declared element rules", () => {
    const program = accepted(
        "function empty():void { new FixedArray<Fin<0>, 0>(); }" +
        "function numbers():void { new FixedArray<uint32, 65536>(); }" +
        "function flags():void { new FixedArray<boolean, 3>(); }" +
        "function nullable():void { new FixedArray<int32 | null, 2>(); }");
    const { item, child, use } = observe(program);
    const library = program.link(child(item(0), 0)).value().valueCore();
    assert.ok(library);
    for (const [index, count] of [0, 65536, 3, 2].entries()) {
        const body = program.entry(use(item(index + 1)).entry()).value().body();
        const built = use(child(child(body, 0), 0));
        assert.equal(built.kind(), "FixedArrayZero");
        assert.equal(built.core()?.same(library), true);
        assert.equal(built.argumentCount(), 0);
        assert.throws(() => built.argumentAt(0));
        assert.equal(built.initializer() === null, true);
        assert.throws(() => built.entry());
        const type = program.type(built.type()).value();
        assert.equal(program.type(type.typeArgument(1)).value().staticLow(), count);
    }
});

test("explicit construction returns the exact checked array to a typed function", () => {
    const program = accepted(
        "function take(value:FixedArray<uint32, 2>):void {}" +
        "function forward():void { take(new FixedArray<uint32, 2>(1, 4294967295)); }");
    const { child, use, item } = observe(program);
    const forward = program.entry(use(item(2)).entry()).value();
    const call = use(child(child(forward.body(), 0), 0));
    const created = use(call.argumentAt(0));
    const library = program.link(child(item(0), 0)).value().valueCore();
    assert.ok(library);
    assert.equal(created.kind(), "FixedArrayElements");
    assert.equal(created.core()?.same(library), true);
    assert.equal(use(created.callee()).kind(), "ArrayTarget");
    assert.equal(use(created.callee()).core()?.same(library), true);
    assert.equal(use(child(created.callee(), 0)).core()?.same(library), true);
    assert.equal(created.initializer() === null, true);
    assert.throws(() => created.entry());
    const take = program.entry(use(item(1)).entry()).value();
    const parameter = program.type(take.callableType()).value().parameterType(0);
    assert.equal(created.type().same(parameter), true);
    const array = program.type(created.type()).value();
    assert.equal(array.kind(), "FixedArray");
    assert.equal(array.typeArgumentCount(), 2);
    assert.equal(program.type(array.typeArgument(0)).value().kind(), "UInt32");
    assert.equal(program.type(array.typeArgument(1)).value().staticLow(), 2);
    assert.equal(created.argumentCount(), 2);
    assert.equal(created.argumentAccess(0), "OwnedArgument");
    assert.equal(created.argumentAccess(1), "OwnedArgument");
    assert.equal(use(created.argumentAt(0)).literalLow(), 1);
    assert.equal(use(created.argumentAt(1)).literalLow(), 4294967295);
});

test("fixed array construction refuses invalid defaults, counts, elements and calls", () => {
    for (const [expression, code] of [
        ["new FixedArray<Fin<4>,1>()", "CALL02"],
        ["new FixedArray<Fin<0>,2>()", "CALL02"],
        ["new FixedArray<uint32,2>(1)", "CALL02"],
        ["new FixedArray<uint32,1>(1,2)", "CALL02"],
        ["new FixedArray<uint32,0>(1)", "CALL02"],
        ["new FixedArray<uint32,1>(value)", "CALL03"],
        ["new FixedArray<uint32,2>(1,-1)", "NUM01"],
        ["new FixedArray<void,0>()", "SIG01"],
        ["new FixedArray<uint32>()", "SIG03"],
        ["new FixedArray<uint32,4294967296>()", "KIND03"],
        ["FixedArray<uint32,1>(1)", "BODY05"]
    ] as const) {
        refused("function bad(value:int32):void{" + expression + ";}", code);
    }
});

test("factory and array dimensions use the selected lexical value even beside a same-spelled type", () => {
    const program = accepted(
        "type Width=boolean;" +
        "function run():void{new FixedArray<Width,Width>(true,false);" +
        "const local:uint32=2;new FixedArray<Fin<local>|null,local>(Fin.from<Width>(1),Fin.from<local>(2));}" +
        "const Width:uint32=size();function size():uint32{return 2;}");
    const { child, item, use } = observe(program);
    const body = program.entry(use(item(2)).entry()).value().body();
    const flags = use(child(child(body, 0), 0));
    const type = program.type(flags.type()).value();
    assert.equal(program.type(type.typeArgument(0)).value().kind(), "Boolean");
    const width = type.typeArgument(1);
    assert.equal(program.type(width).value().staticLow(), 2);
    assert.equal(use(child(flags.callee(), 2)).declaration().same(use(item(3)).declaration()), true);
    const nested = use(child(child(body, 2), 0));
    const nestedType = program.type(nested.type()).value();
    assert.equal(use(child(nested.callee(), 2)).local().same(child(body, 1)), true);
    assert.equal(nestedType.typeArgument(1).same(width), true);
    for (const slot of [0, 1]) {
        const factory = use(nested.argumentAt(slot));
        assert.equal(factory.kind(), "FinFrom");
        assert.equal(factory.type().same(nestedType.typeArgument(0)), true);
    }
    refused("function run(width:uint32):void{new FixedArray<boolean,width>();}", "KIND03");
});

test("only length is decided at specialization; an open element supplies no copy or default", () => {
    for (const [expression, legal, wrong] of [
        ["new FixedArray<string,N>()", 0, 1],
        ["new FixedArray<int32,N>(1,2)", 2, 0]
    ] as const) {
        const body = "function build<N extends comptime<uint32>>():void{" + expression + ";}";
        const run = (size: number) => body + "function run():void{build<" + size + ">();}";
        accepted(run(legal));
        const source = run(wrong);
        const issue = refused(source, "CALL02");
        assert.equal(issue.span().start(), collections.length + source.indexOf(expression));
        assert.equal(issue.related().at(0).span().start(), collections.length + source.lastIndexOf("build<"));
        assert.equal(issue.expected(), wrong);
        assert.equal(issue.actual(), legal);
    }
    refused("function build<N extends comptime<uint32>>():void{new FixedArray<uint32,N>(false);}", "CALL03");
    refused("function build<T,N extends comptime<uint32>>(value:T):void{new FixedArray<T,N>(value);}", "BODY04");
    const drop = "function build<T,N extends comptime<uint32>>():void{new FixedArray<T,N>();}";
    refused(drop + "function run():void{build<string,0>();}", "FINISH02");
    const open = "function build<T,N extends comptime<uint32>>():FixedArray<T,N>{return new FixedArray<T,N>();}";
    accepted(open + "function run():void{build<string,0>();}");
    refused(open + "function run():void{build<int32,1>();}", "CALL02");
    refused(open + "function run():void{build<void,0>();}", "SIG01");
});

test("each explicit element transfers its value and respects an earlier exclusive argument", () => {
    const prefix = "class Item{}function build():void{let item=new Item();";
    const program = accepted(prefix + "new FixedArray<Item,1>(move(item));}");
    const { child, item, use } = observe(program);
    const body = program.entry(use(item(2)).entry()).value().body();
    const array = use(child(child(body, 1), 0));
    assert.equal(use(array.argumentAt(0)).kind(), "ExplicitMove");
    refused(prefix + "new FixedArray<Item,1>(item);}", "BODY04");
    const touch = "function touch(first:mut<uint32>,second:FixedArray<uint32,1>):void{}" +
        "function run(value:mut<uint32>):void{touch(value,new FixedArray<uint32,1>(";
    accepted(touch + "1));}");
    refused(touch + "value));}", "ACCESS03");
});

test("array construction and a selected owning formal copy the element, never the array", () => {
    const program = accepted("function take(first:owned<int32>,next:mut<int32>):void{}" +
        "function run(flag:boolean,a:mut<FixedArray<int32,2>>,b:mut<FixedArray<int32,2>>):void{" +
        "take((flag?a:b)[0],a[0]);new FixedArray<int32,1>(a[0]);}");
    const { item, child, use } = observe(program);
    const body = program.entry(use(item(2)).entry()).value().body();
    for (const slot of [0, 1]) {
        const operation = use(child(child(body, slot), 0));
        assert.equal(operation.argumentAccess(0), "OwnedArgument");
        const element = use(operation.argumentAt(0));
        assert.equal(element.kind(), "IndexCopy");
        assert.equal(element.indexMode(), "Constant");
    }
    const prefix = "class Token{}function take(t:owned<Token>):void{}function run(a:FixedArray<Token,1>):void{";
    for (const consumer of ["take", "new FixedArray<Token,1>"]) {
        refused(prefix + consumer + "(a[0]);}", "BODY04");
    }
});

test("choice indexing protects the possible bases, then only the selected cell through return", () => {
    const prefix = "function edit(v:mut<FixedArray<int32,2>>):uint32{return 0;}" +
        "function take(first:int32,next:mut<int32>):void{}" +
        "function run(flag:boolean,x:mut<FixedArray<int32,2>>,y:mut<FixedArray<int32,2>>):void{";
    accepted(prefix + "take((flag?x:y)[1],x[0]);}");
    accepted(prefix + "take((false?x:y)[edit(x)],x[0]);}");
    const same = prefix + "take((flag?x:y)[0],x[0]);}";
    assert.equal(refused(same, "ACCESS03").span().start(), collections.length + same.lastIndexOf("x[0]"));
    const revoked = prefix + "take((flag?x:y)[edit(x)],y[0]);}";
    assert.equal(refused(revoked, "ACCESS03").span().start(), collections.length + revoked.lastIndexOf("x"));
});

test("an enormous zero-fill is a single operation; all lower work cuts remain terminal", () => {
    const text = collections + "function sizes(input:uint32):void{new FixedArray<uint32,4294967295>();" +
        "new FixedArray<Fin<4>|null,2>(Fin.from<4>(input),null);}" + good;
    const run = (work: number) => check(text, new ProjectLimits(1, text.length, 300, 100, 100, work, 100, evaluation));
    assert.equal(run(222).kind(), Accepted);
    for (let work = 0; work < 222; work += 1) {
        const answer = run(work);
        assert.equal(answer.kind(), Limited);
        assert.equal(answer.limit().dimension(), "work");
        assert.equal(answer.limit().ceiling(), work);
        assert.throws(() => answer.program());
    }
});
