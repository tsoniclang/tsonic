import assert from "node:assert/strict";
import { test } from "node:test";
import { resolved } from "../fixtures/declarations.ts";
import {
    Catalog,
    type HeaderId,
    NumericBits,
    PrerequisiteAnswer,
    domainInt32,
    domainUInt32,
    kindBoolean,
    mutablePassing,
    numericTerm,
    typeName,
} from "../owners/client.mjs";

const dim = "class Dim<N extends comptime<uint32>> implements Copy{}";
const chainFor = (value: string) => "type Outer=Inner;type Inner=Dim<size>;const size:" + value + ";" + dim;
const chain = chainFor("uint32=4");
const negative = chainFor("int32=-1");

const imports = `
    import { Copy, Clone } from "lang:capabilities";
    import { comptime } from "lang:comptime";
    import { drop } from "lang:classes";`;

function prepare(text = chain) {
    const state = resolved(text + imports);
    const { bindings, headers, reports } = state;
    assert.equal(reports.errorCount(), 0, text);
    const key = (position: number) => {
        const task = headers.dependency(bindings.declarationAt(position));
        assert.ok(task, text);
        return task;
    };
    const request = (id: HeaderId) => {
        const pending = headers.state(id).pending();
        assert.ok(pending);
        return pending;
    };
    const answer = (id: HeaderId, reply: PrerequisiteAnswer) => headers.complete(bindings, id, reply, reports);
    const term = (n: number, domain = domainUInt32) =>
        numericTerm(headers.editTypes(), domain, new NumericBits(0, 0, 0, n));
    const publish = () => {
        if (headers.taskCount()) {
            assert.ok(headers.validate(bindings, reports));
        }
        assert.ok(headers.finishDomains(bindings, reports));
        assert.ok(headers.finishStorage(bindings, reports));
        return headers.publish(reports);
    };
    return { ...state, key, request, answer, term, publish };
}

test("only delayed body inputs keep annotation work after publication", () => {
    const box = "class Box<T extends Clone> { x: T; }";
    for (const delayed of [false, true]) {
        const length = delayed ? "n" : "4";
        const uses = "type B = Box<int32>; type D = Dim<4>; type E = D;";
        const body = "function f(): void { const n: uint32 = 4; const xs = new int32[" + length + "](); }";
        const { publish, syntax, bindings, reports } = prepare(box + dim + uses + body);
        const head = (index: number) => syntax.child(syntax.child(syntax.definition(index), 1), 0);
        const headers = publish();
        assert.equal(headers.hasAnnotationWork(), delayed);
        assert.ok(headers.constructorNamed(bindings, head(3), reports));
        assert.ok(headers.constructorNamed(bindings, head(4), reports));
        assert.equal(headers.constructorNamed(bindings, syntax.child(syntax.definition(5), 1), reports), null);
        assert.equal(reports.errorCount(), 0);
    }
});

test("a forward alias waits for its actual dependency and rejects early or replayed answers", () => {
    const { headers, bindings, reports, key, request, answer, term, publish } = prepare();
    assert.equal(headers.taskCount(), 2);
    const outer = key(0),
        inner = key(1);
    const alias = request(outer),
        extent = request(inner);
    assert.equal(alias.dependency()?.position, inner.position);
    assert.equal(extent.constant()?.position, 2);
    assert.equal(headers.at(bindings.declarationAt(0)), null);
    assert.throws(() => headers.publish(reports), /Incomplete header task/);
    const complete = PrerequisiteAnswer.dependency(alias, inner);
    assert.throws(() => answer(outer, complete), /Pending header dependency/);
    assert.throws(() => answer(inner, complete), /different task/);
    assert.throws(() => answer(outer, PrerequisiteAnswer.dependency(alias, outer)), /Wrong header/);
    const size = term(4);
    assert.throws(
        () => answer(inner, PrerequisiteAnswer.constant(extent, bindings.declarationAt(3), size)),
        /Wrong constant/,
    );
    const reply = PrerequisiteAnswer.constant(extent, bindings.declarationAt(2), size);
    assert.equal(answer(inner, reply).finished()?.position, 1);
    assert.throws(() => answer(inner, reply), /Stale/);
    assert.equal(answer(outer, complete).finished()?.position, 0);
    const result = publish();
    const aliasType = result.at(bindings.declarationAt(0))?.alias();
    assert.ok(aliasType);
    assert.equal(aliasType.position, result.at(bindings.declarationAt(1))?.alias()?.position);
    assert.equal(result.types().argument(aliasType, 0).position, size.position);
    assert.equal(result.typeAt(extent.site())?.position, size.position);
});

test("the same task, position and site cannot identify a different header prerequisite", () => {
    const { bindings, key, request, answer, term } = prepare();
    const outer = key(0),
        inner = key(1);
    const alias = request(outer),
        extent = request(inner);
    const size = bindings.declarationAt(2),
        value = term(4);
    for (const wrong of [extent.withConstant(bindings.declarationAt(3)), extent.withDependency(outer)]) {
        assert.throws(() => answer(inner, PrerequisiteAnswer.constant(wrong, size, value)), /Stale/);
    }
    assert.equal(answer(inner, PrerequisiteAnswer.constant(extent, size, value)).finished()?.position, 1);
    for (const wrong of [alias.withDependency(outer), alias.withConstant(size)]) {
        assert.throws(() => answer(outer, PrerequisiteAnswer.dependency(wrong, inner)), /Stale/);
    }
    assert.equal(answer(outer, PrerequisiteAnswer.dependency(alias, inner)).finished()?.position, 0);
});

test("a known int32 fits the uint32 input by its value", () => {
    const { bindings, reports, key, request, answer, term, publish } = prepare(chainFor("int32=4"));
    const outer = key(0),
        inner = key(1);
    const extent = request(inner);
    const reply = PrerequisiteAnswer.constant(extent, bindings.declarationAt(2), term(4, domainInt32));
    assert.equal(answer(inner, reply).finished()?.position, 1);
    assert.equal(answer(outer, PrerequisiteAnswer.dependency(request(outer), inner)).finished()?.position, 0);
    const fitted = term(4);
    const result = publish();
    const alias = result.at(bindings.declarationAt(0))?.alias();
    assert.ok(alias);
    assert.equal(result.types().argument(alias, 0).position, fitted.position);
    assert.equal(reports.errorCount(), 0);
});

test("an out-of-range constant fails the exact use and its dependent without a second diagnostic", () => {
    const { bindings, headers, reports, syntax, key, request, answer, term } = prepare(negative);
    const outer = key(0),
        inner = key(1);
    const extent = request(inner);
    const reply = PrerequisiteAnswer.constant(extent, bindings.declarationAt(2), term(0xffff_ffff, domainInt32));
    const failed = answer(inner, reply);
    assert.equal(failed.failure()?.position, extent.site().position);
    assert.throws(() => answer(inner, reply), /Stale/);
    const through = answer(outer, PrerequisiteAnswer.dependency(request(outer), inner));
    assert.equal(through.failure()?.position, extent.site().position);
    assert.equal(reports.errorCount(), 1);
    const diagnostic = reports.rejection(syntax).diagnostics[0];
    assert.equal(diagnostic?.code, "CONST03");
    assert.equal(diagnostic?.reason, "-1 does not fit uint32.");
    assert.equal(diagnostic?.site.start, negative.indexOf("size"));
    assert.throws(() => headers.publish(reports), /Incomplete/);
});

test("completed declarations expose callable, class, field, hook and inferred constant facts", () => {
    const { bindings, headers, reports, syntax, publish } = prepare(
        "class Item { value:boolean; @drop release(this:mut<Item>):void{} }const ready=true;function flag():boolean{return ready;}",
    );
    const owner = bindings.declarationAt(0),
        field = bindings.declarationAt(1),
        hook = bindings.declarationAt(2);
    const constant = bindings.declarationAt(3),
        fn = bindings.declarationAt(4);
    const bool = headers.editTypes().primitive(kindBoolean);
    assert.throws(() => headers.publish(reports), /unfinished/);
    assert.equal(headers.at(constant), null);
    headers.inferConstant(syntax, constant, bool);
    assert.throws(() => headers.inferConstant(syntax, constant, bool), /inferred constant/);
    const result = publish();
    const type = result.at(owner)?.aggregate();
    assert.ok(type);
    assert.equal(result.component(type, field)?.position, bool.position);
    assert.equal(result.at(field)?.field()?.position, bool.position);
    assert.equal(result.at(constant)?.constant()?.position, bool.position);
    assert.equal(result.dropHook(owner)?.position, hook.position);
    assert.equal(result.requiresFinish(owner), false);
    assert.deepEqual(result.receiverAccess(hook), mutablePassing);
    assert.equal(result.bodyResult(fn)?.position, bool.position);
    const signature = result.at(fn)?.callable();
    assert.ok(signature);
    assert.equal(typeName(result.types().kind(signature)), "Callable");
});

test("one declaration advances through two constant requests without accepting an earlier answer again", () => {
    const { key, request, answer, term, publish, bindings } = prepare(
        "type Pair=Grid<width,height>;const width:uint32=3;const height:uint32=7;" +
            "class Grid<X extends comptime<uint32>,Y extends comptime<uint32>>{}",
    );
    const id = key(0),
        first = request(id);
    const width = term(3),
        height = term(7);
    const reply = PrerequisiteAnswer.constant(first, bindings.declarationAt(1), width);
    const second = answer(id, reply).pending();
    assert.ok(second);
    assert.equal(second.position, first.position + 1);
    assert.equal(second.constant()?.position, 2);
    assert.throws(() => answer(id, reply), /Stale/);
    assert.ok(answer(id, PrerequisiteAnswer.constant(second, bindings.declarationAt(2), height)).finished());
    const result = publish();
    const pair = result.at(bindings.declarationAt(0))?.alias();
    assert.ok(pair);
    assert.equal(result.types().argument(pair, 0).position, width.position);
    assert.equal(result.types().argument(pair, 1).position, height.position);
});

test("a delayed binder domain finishes independently of its declaration", () => {
    const { key, request, answer, term, publish, bindings, headers } = prepare(
        "class Cells<N extends comptime<Word<size>>>{}type Word<K extends comptime<uint32>>=uint32;const size:uint32=4;",
    );
    assert.equal(headers.taskCount(), 2);
    const declaration = key(0),
        header = request(declaration);
    const domain = header.dependency();
    assert.ok(domain);
    assert.notEqual(domain.position, declaration.position);
    const input = request(domain);
    assert.equal(input.constant()?.position, 2);
    const reply = PrerequisiteAnswer.constant(input, bindings.declarationAt(2), term(4));
    assert.equal(answer(domain, reply).finished()?.position, 0);
    assert.equal(headers.at(bindings.declarationAt(0)), null);
    assert.equal(answer(declaration, PrerequisiteAnswer.dependency(header, domain)).finished()?.position, 0);
    assert.ok(publish().at(bindings.declarationAt(0))?.aggregate());
});

test("failed admission while answering a request cannot produce an empty success", () => {
    const { bindings, headers, reports } = resolved(negative + imports, 0);
    const key = headers.dependency(bindings.declarationAt(1));
    assert.ok(key);
    const pending = headers.state(key).pending();
    assert.ok(pending);
    const term = numericTerm(headers.editTypes(), domainInt32, new NumericBits(0, 0, 0, 0xffff_ffff));
    const reply = PrerequisiteAnswer.constant(pending, bindings.declarationAt(2), term);
    const state = headers.complete(bindings, key, reply, reports);
    assert.equal(state.failure()?.position, pending.site().position);
    assert.throws(() => headers.publish(reports), /Incomplete/);
    assert.equal(reports.limit(new Catalog()).usage.dimension.name, "diagnostics");
});

test("a published implementation and its required signature stay specific to the claiming class", () => {
    const { bindings, syntax, publish } = prepare(
        "interface Compare<T>{compare(a:this,b:T):boolean;}" +
            "class Left implements Compare<string>{compare(one:Left,two:string):boolean{return true;}}" +
            "class Right implements Compare<string>{compare(one:Right,two:string):boolean{return false;}}",
    );
    const result = publish();
    const required = bindings.declarationAt(1);
    for (const owner of [2, 4]) {
        const claims = syntax.implementations(syntax.definition(owner));
        assert.ok(claims);
        const head = syntax.constraintHead(syntax.child(claims, 0));
        const actual = result.implementation(head, required);
        assert.equal(actual?.position, owner + 1);
        assert.ok(actual);
        const signature = result.at(actual)?.callable();
        assert.ok(signature);
        const self = result.types().parameterType(signature, 0);
        assert.equal(result.types().nominalOwner(self).position, owner);
    }
});

test("typing projects the bound signature from the published predicate without choosing an implementation", () => {
    const { bindings, syntax, publish, reports } = prepare(
        "interface Compare<T>{compare(a:this,b:T):boolean;}" +
            "function test<U extends Compare<string>>(value:U):void{}",
    );
    const result = publish();
    const required = bindings.declarationAt(1);
    const parameters = syntax.child(syntax.definition(2), 1);
    const bound = syntax.child(syntax.child(parameters, 0), 1);
    const head = syntax.constraintHead(bound);
    const signature = result.boundMethod(bindings, bindings.declarationAt(2), required, reports);
    assert.equal(reports.errorCount(), 0);
    assert.ok(signature);
    assert.equal(result.implementation(head, required), null);
    const types = result.types();
    assert.equal(typeName(types.kind(types.parameterType(signature, 1))), "String");
    const fn = result.at(bindings.declarationAt(2))?.callable();
    assert.ok(fn);
    assert.equal(types.parameterType(signature, 0).position, types.parameterType(fn, 0).position);
});

test("a field belongs only to its declared class for generic and plain receivers", () => {
    const { bindings, publish } = prepare(
        "class A { value:int32; } class B { value:boolean; }" + "class Box<T> { value:T; } type Cell=Box<boolean>;",
    );
    const result = publish();
    const a = result.at(bindings.declarationAt(0))?.aggregate();
    const cell = result.at(bindings.declarationAt(6))?.alias();
    assert.ok(a && cell);
    const field = (position: number) => bindings.declarationAt(position);
    const direct = result.component(a, field(1)),
        projected = result.component(cell, field(5));
    assert.ok(direct && projected);
    assert.equal(typeName(result.types().kind(direct)), "Int32");
    assert.equal(typeName(result.types().kind(projected)), "Boolean");
    assert.throws(() => result.component(a, field(3)), /Field does not belong/);
    assert.throws(() => result.component(a, field(5)), /Field does not belong/);
    assert.throws(() => result.component(cell, field(1)), /Field does not belong/);
    assert.throws(() => result.component(a, field(0)), /Field does not belong/);
    assert.throws(() => result.component(direct, field(1)), /Field does not belong/);
});

test("a grouped result and its underlying application keep the same access mode", () => {
    const { bindings, syntax, publish } = prepare(
        "function read(x:int32):((borrow<int32,x>)){return x;}" +
            "function change(x:mut<int32>):((mut<int32,x>)){return x;}" +
            "function value(x:int32):int32{return x;}",
    );
    const annotations = [0, 1, 2].map(slot => syntax.child(bindings.definition(bindings.declarationAt(slot)), 2));
    const result = publish();
    for (const [slot, node] of annotations.entries()) {
        const access = result.loanAccess(node);
        assert.equal(access.read(), slot === 0);
        assert.equal(access.value(), slot === 2);
        if (slot < 2) {
            const application = syntax.child(syntax.child(node, 0), 0);
            assert.deepEqual(result.loanAccess(application), access);
        }
    }
});
