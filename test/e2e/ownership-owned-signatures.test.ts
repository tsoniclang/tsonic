import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, ProjectRoot, Rejected, SourceProject, checkSource } from "../reader/client.mjs";
import { check, generous, good, observe, root, source } from "../fixtures/consumer.ts";

test("an aliased core owned import is type-only and distinct from read and mutable inputs", () => {
    const text = 'import {owned as Take,int32,mut as Change} from "tsonic/core";' +
        "function read(plain:int32):void{}" +
        "function change(value:Change<int32>):void{}" +
        "function take(value:Take<int32>):void{}" +
        "export function main():void{let value:int32=1;read(1);change(value);take(2);}";
    const result = checkSource(new SourceProject(ProjectRoot.application(root()), [source(text)], [], generous, false));
    assert.equal(result.kind(), Accepted, text);
    const program = result.program();
    const { use, item, child } = observe(program);
    const edge = program.link(child(item(0), 0)).value();
    const core = edge.typeCore();
    assert.ok(core);
    assert.equal(edge.valueCore(), null);
    assert.equal(program.core(core).value().name(), "owned");
    assert.equal(program.core(core).value().kind(), "OwnedAccess");
    const readSignature = program.type(use(item(1)).callableType()).value();
    const changeSignature = program.type(use(item(2)).callableType()).value();
    const declaredCallable = use(item(3)).callableType();
    const takeSignature = program.type(declaredCallable).value();
    assert.equal(readSignature.parameterAccess(0), "ReadArgument");
    assert.equal(changeSignature.parameterAccess(0), "MutArgument");
    assert.equal(takeSignature.parameterAccess(0), "OwnedArgument");
    const formal = child(item(3), 1);
    const head = use(child(child(formal, 1), 0));
    assert.equal(head.core()?.same(core), true);
    assert.equal(takeSignature.parameterType(0).same(use(formal).type()), true);
    assert.equal(program.type(takeSignature.parameterType(0)).value().kind(), "Int32");
    const readCall = use(child(child(program.entry(program.root().entry()).value().body(), 1), 0));
    const changeCall = use(child(child(program.entry(program.root().entry()).value().body(), 2), 0));
    const takeCall = use(child(child(program.entry(program.root().entry()).value().body(), 3), 0));
    assert.equal(readCall.argumentAccess(0), "ReadArgument");
    assert.equal(changeCall.argumentAccess(0), "MutArgument");
    assert.equal(takeCall.argumentAccess(0), "OwnedArgument");
    assert.equal(takeCall.callableType().same(declaredCallable), true);
    assert.equal(takeCall.argumentCount(), 1);
    assert.throws(() => takeCall.argumentAccess(1), RangeError);
});

test("same-spelled aliases gain nothing and owned rejects invalid placements, duplicates and operators", () => {
    const localText = "type owned<T>=T;function inspect(value:owned<int32>):void{}" +
        "export function main():void{inspect(1);}";
    const localResult = check(localText);
    assert.equal(localResult.kind(), Accepted, localText);
    const localProgram = localResult.program();
    const { use, item, child } = observe(localProgram);
    const localSignature = localProgram.type(use(item(1)).callableType()).value();
    assert.equal(localSignature.parameterAccess(0), "ReadArgument");
    const localCall = use(child(child(localProgram.entry(localProgram.root().entry()).value().body(), 0), 0));
    assert.equal(localCall.argumentAccess(0), "ReadArgument");
    const prefix = 'import {int32,mut,operators,owned} from "tsonic/core";';
    function refuse(body: string, code: string): void {
        const text = prefix + body;
        const result = checkSource(new SourceProject(ProjectRoot.application(root()), [source(text)], [], generous, false));
        assert.equal(result.kind(), Rejected, text);
        assert.equal(result.diagnostics().at(0).code(), code, text);
        assert.throws(() => result.program());
    }
    refuse("function invalid(value:owned):void{}" + good, "SIG08");
    refuse("function invalid(value:owned<mut<int32>>):void{}" + good, "SIG08");
    refuse("function invalid(value:owned<owned<int32>>):void{}" + good, "SIG08");
    refuse("function invalid(value:owned<int32>|null):void{}" + good, "SIG08");
    refuse("function invalid():owned<int32>{return 1;}" + good, "SIG08");
    refuse("function take(value:owned<int32>):void{}function take(value:int32):void{}" + good, "BIND01");
    refuse("class Cell{static [operators.add](left:owned<Cell>,right:Cell):void{}}" + good, "OP02");
});
