import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

const library = 'import {FixedArray,Fin} from "tsonic/collections";';

function accept(source: string) {
    const result = check(source + good);
    assert.equal(result.kind(), Accepted, source);
    return result.program();
}

function refuse(source: string, code: string) {
    const outcome = check(source + good);
    assert.equal(outcome.kind(), Rejected, source);
    assert.throws(() => outcome.program());
    const error = outcome.diagnostics().at(0);
    assert.equal(error.code(), code, source);
    return error;
}

test("a narrowed constant element copies its present value while retaining union storage", () => {
    const source = library + "function read(values:FixedArray<int32|null,2>):int32{" +
        "if(values[0]===null)return 0;return values[0];}";
    const program = accept(source);
    const { item, child, use } = observe(program);
    const entry = program.entry(use(item(1)).entry()).value();
    const callable = program.type(entry.callableType()).value();
    const array = program.type(callable.parameterType(0)).value();
    const element = array.typeArgument(0);
    assert.equal(array.kind(), "FixedArray");
    assert.equal(program.type(element).value().kind(), "Union");
    const returned = use(child(child(entry.body(), 1), 0));
    assert.equal(returned.kind(), "IndexCopy");
    assert.equal(returned.indexMode(), "Constant");
    assert.equal(returned.type().same(entry.resultType()), true);
    assert.equal(returned.storageType().same(element), true);
    assert.equal(use(child(returned.node(), 0)).type().same(callable.parameterType(0)), true);
    assert.equal(use(child(returned.node(), 1)).literalLow(), 0);
});

test("assignments and compounds publish index places with constant, dynamic and bounded modes", () => {
    const source = library + "function write(values:mut<FixedArray<int32,4>>,index:uint32,slot:Fin<4>):void{" +
        "values[1]=2;values[index]+=1;values[slot]+=1;}";
    const program = accept(source);
    const { item, child, use } = observe(program);
    const entry = program.entry(use(item(1)).entry()).value();
    const callable = program.type(entry.callableType()).value();
    assert.equal(callable.parameterAccess(0), "MutArgument");
    const array = program.type(callable.parameterType(0)).value();
    const element = array.typeArgument(0);
    const body = entry.body();
    const first = use(child(child(body, 0), 0));
    assert.equal(first.kind(), "ReplaceIndex");
    const firstDestination = use(child(first.node(), 0));
    assert.equal(firstDestination.kind(), "IndexPlace");
    assert.equal(firstDestination.indexMode(), "Constant");
    assert.equal(firstDestination.type().same(element), true);
    assert.equal(firstDestination.storageType().same(element), true);
    assert.throws(() => first.storageType());
    const second = use(child(child(body, 1), 0));
    assert.equal(second.kind(), "Compound");
    const secondDestination = use(child(second.node(), 0));
    assert.equal(secondDestination.kind(), "IndexPlace");
    assert.equal(secondDestination.indexMode(), "Dynamic");
    assert.equal(secondDestination.storageType().same(element), true);
    const third = use(child(child(body, 2), 0));
    assert.equal(third.kind(), "Compound");
    const thirdDestination = use(child(third.node(), 0));
    assert.equal(thirdDestination.kind(), "IndexPlace");
    assert.equal(thirdDestination.indexMode(), "Bounded");
    assert.equal(thirdDestination.type().same(element), true);
    assert.equal(thirdDestination.storageType().same(element), true);
});

test("a narrowed nullable constant cell survives writes to a disjoint constant cell", () => {
    const source = library + "function preserve(values:mut<FixedArray<int32|null,2>>,flag:boolean):int32{" +
        "if(values[0]===null)return 0;values[1]=3;if(flag)values[1]=4;return values[0];}";
    const program = accept(source);
    const { item, child, use } = observe(program);
    const entry = program.entry(use(item(1)).entry()).value();
    const callable = program.type(entry.callableType()).value();
    const array = program.type(callable.parameterType(0)).value();
    const element = array.typeArgument(0);
    const body = entry.body();
    const assignment = use(child(child(body, 1), 0));
    assert.equal(assignment.kind(), "ReplaceIndex");
    const destination = use(child(assignment.node(), 0));
    assert.equal(destination.kind(), "IndexPlace");
    assert.equal(destination.indexMode(), "Constant");
    assert.equal(destination.storageType().same(element), true);
    const returned = use(child(child(body, 3), 0));
    assert.equal(returned.kind(), "IndexCopy");
    assert.equal(returned.indexMode(), "Constant");
    assert.equal(returned.type().same(entry.resultType()), true);
    assert.equal(returned.storageType().same(element), true);
});

test("writing through a read-only array parameter is refused", () => {
    refuse(library + "function overwrite(values:FixedArray<int32,4>):void{values[1]=2;}", "FIELD06");
});

test("an incompatible element value is refused on assignment", () => {
    refuse(library + "function overwrite(values:mut<FixedArray<int32,4>>):void{values[1]=true;}", "BODY02");
});

test("a dynamic write invalidates a constant cell proof before a strict return", () => {
    const source = library + "function invalidate(values:mut<FixedArray<int32|null,2>>,index:uint32):int32{" +
        "if(values[0]===null)return 0;values[index]=null;return values[0];}";
    const error = refuse(source, "BODY02");
    assert.equal(error.span().start(), source.lastIndexOf("values[0]"));
});

test("reassigning the same constant cell invalidates its proof before a strict return", () => {
    const source = library + "function replace(values:mut<FixedArray<int32|null,2>>):int32{" +
        "if(values[0]===null)return 0;values[0]=null;return values[0];}";
    const error = refuse(source, "BODY02");
    assert.equal(error.span().start(), source.lastIndexOf("values[0]"));
});
