import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, ModuleKey, ProjectRoot, Rejected, SourceInput, SourceProject } from "../reader/client.mjs";
import { generous, good, observe, root, source } from "../fixtures/consumer.ts";

const libraryKey = new ModuleKey("app", "library");

function library(text: string) {
    return new SourceInput(libraryKey, "library.ts", "src/library.ts", new TextEncoder().encode(text));
}

function downstream(definitions: string, caller: string, reverse: boolean) {
    const inputs = [library(definitions), source(caller + good)];
    if (reverse) inputs.reverse();
    return checkSource(new SourceProject(ProjectRoot.application(root()), inputs, [], generous));
}

test("ordinary generic calls do not reopen their family under concrete downstream substitution", () => {
    const fallback = 'function describe<T>(value:T):string{return "generic";}';
    const specific = 'function describe(value:int32):string{return "integer";}';
    const caller = `import {display} from "./library.js";
const numeric=display<int32>(42);
const text=display<string>("name");`;
    for (const reverse of [false, true]) {
        const definitions = (reverse ? specific + fallback : fallback + specific)
            + "export function display<T>(value:T):string{return describe(value);}";
        const outcome = downstream(definitions, caller, reverse);
        assert.equal(outcome.kind(), Accepted);
        const { item, use } = observe(outcome.program());
        assert.equal(use(item(1)).constant().text(), "generic");
        assert.equal(use(item(2)).constant().text(), "generic");
        const direct = downstream(definitions + "function tied():string{return describe(int32(42));}", caller, reverse);
        assert.equal(direct.kind(), Rejected);
        assert.equal(direct.diagnostics().at(0).code(), "CALL04");
    }
});

test("an exported template admits symbolic widths but ties a closed error to the downstream use", () => {
    const definition = "export function offset<N extends comptime<uint32>>():int32{return comptime(int32(1) << N);}";
    const standalone = (body: string) => checkSource(new SourceProject(
        ProjectRoot.library([libraryKey]), [library(body)], [], generous));
    const open = standalone(definition);
    assert.equal(open.kind(), Accepted);
    assert.equal(open.program().entries().count(), 0);
    const invalid = standalone(definition.replace("int32(1)", "float32(1)"));
    assert.equal(invalid.kind(), Rejected);
    assert.equal(invalid.diagnostics().at(0).code(), "BODY03");
    const caller = 'import {offset} from "./library.js";const first=offset<1>();const second=offset<5>();';
    for (const reverse of [false, true]) {
        const valid = downstream(definition, caller, reverse);
        assert.equal(valid.kind(), Accepted);
        const { use, item } = observe(valid.program());
        assert.equal(use(item(1)).constant().low(), 2);
        assert.equal(use(item(2)).constant().low(), 32);
        const bad = caller.replace("<5>", "<32>");
        const failure = downstream(definition, bad, reverse);
        assert.equal(failure.kind(), Rejected);
        assert.throws(() => failure.program());
        const issue = failure.diagnostics().at(0);
        assert.equal(issue.code(), "NUM04");
        assert.equal(issue.span().key().compare(libraryKey), 0);
        assert.equal(issue.span().start(), definition.indexOf("N)"));
        const origin = issue.related().at(1).span();
        assert.equal(origin.key().compare(root()), 0);
        assert.equal(origin.start(), bad.indexOf("offset<32>"));
    }
});

test("an unused importer must bind a right-owned matrix product in original source order", () => {
    const definitions = `export class Rows<M extends comptime<uint32>, K extends comptime<uint32>> {}
export class Columns<K extends comptime<uint32>, N extends comptime<uint32>> {
    static [operators.multiply]<M extends comptime<uint32>, K extends comptime<uint32>, N extends comptime<uint32>>(
        left: Rows<M,K>, right: Columns<K,N>
    ):Rows<M,N> { return new Rows<M,N>(); }
}`;
    const caller = `import {Rows,Columns} from "./library.js";
function unused(left:Rows<2,3>, right:Columns<3,4>):Rows<2,4> {return left * right;}`;
    for (const reverse of [false, true]) {
        const outcome = downstream(definitions, caller, reverse);
        assert.equal(outcome.kind(), Accepted);
        const program = outcome.program();
        const { item, use, child } = observe(program);
        const body = program.entry(use(item(1)).entry()).value().body();
        const site = child(child(body, 0), 0);
        const call = use(site);
        assert.equal(call.kind(), "OperatorCall");
        assert.equal(call.operator(), "Multiply");
        const owner = program.declaration(call.declaration()).value().module();
        assert.equal(program.source(owner).value().key().compare(libraryKey), 0);
        for (const position of [0, 1]) assert.equal(call.argumentAt(position).same(child(site, position)), true);
        for (const [index, size] of [2, 3, 4].entries()) {
            assert.equal(program.type(call.typeArgument(index)).value().staticLow(), size);
        }
        const bad = downstream(definitions, caller.replace("Columns<3,4>", "Columns<2,4>"), reverse);
        assert.equal(bad.kind(), Rejected);
        assert.equal(bad.diagnostics().at(0).code(), "CALL06");
    }
});
