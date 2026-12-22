import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

const definitions = 'import {FixedArray,Fin} from "tsonic/collections";' + `
type Pair<T>=FixedArray<T,2>;
type Rows<T,N extends comptime<uint32>>=FixedArray<Pair<T>,N>;
function observeRow<T,N extends comptime<uint32>>(rows:Rows<T,N>,position:Fin<N>):void{}`;

test("nested applications infer the element and a single extent shared with Fin", () => {
    const text = definitions + `
function run(rows:FixedArray<FixedArray<boolean,2>,3>,position:Fin<3>):void{
    observeRow(rows,position);
    observeRow<boolean,3>(rows,position);
}`;
    const result = check(text + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { child, item, use } = observe(program);
    const body = program.entry(use(item(4)).entry()).value().body();
    const first = use(child(child(body, 0), 0));
    const second = use(child(child(body, 1), 0));
    const entry = program.entry(first.entry()).value();
    assert.equal(first.entry().same(second.entry()), true);
    assert.equal(entry.functionNode().same(item(3)), true);
    const rows = program.type(use(first.argumentAt(0)).type()).value();
    const row = program.type(rows.typeArgument(0)).value();
    const position = program.type(use(first.argumentAt(1)).type()).value();
    assert.equal(program.type(row.typeArgument(1)).value().staticLow(), 2);
    assert.equal(program.type(rows.typeArgument(1)).value().staticLow(), 3);
    for (const selected of [first, use(first.callee()), entry]) {
        assert.equal(selected.typeArgument(0).same(row.typeArgument(0)), true);
        assert.equal(selected.typeArgument(1).same(rows.typeArgument(1)), true);
        assert.equal(selected.typeArgument(1).same(position.typeArgument(0)), true);
    }
});

test("a repeated extent must agree even in an unused generic definition", () => {
    for (const [parameters, position] of [
        ["", "rows:Rows<boolean,3>,position:Fin<2>"],
        ["<N extends comptime<uint32>,M extends comptime<uint32>>", "rows:Rows<boolean,N>,position:Fin<M>"]
    ] as const) {
        const text = definitions + "function run" + parameters + "(" + position + "):void{observeRow(rows,position);}";
        const result = check(text + good);
        assert.equal(result.kind(), Rejected);
        const error = result.diagnostics().at(0);
        assert.equal(error.code(), "CALL06");
        assert.equal(error.span().start(), text.lastIndexOf("position"));
    }
});
