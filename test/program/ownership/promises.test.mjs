import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../build.mjs";

let inspect;
before(async () => {
    const client = await compileClient("test/program/ownership/promises.tsonic.ts");
    inspect = source => client.promises(Buffer.from(source))
        .map(p => [p.result, p.input, p.source, p.mutable, p.cleanup, p.path]);
});

const pair = `class Pair {
    a: borrow<int32, left>;
    b: mut<int32, right>;
    constructor(right: mut<int32>, left: int32) { this.b = right; this.a = left; }
}`;

test("constructor results use field order and explicit parameter positions", () => {
    assert.deepEqual(inspect(pair), [
        [0, 1, null, false, false, [0]],
        [1, 0, null, true, false, [1]],
    ]);
});

test("an owned input forwards only its matching carried loan to each result field", () => {
    assert.deepEqual(inspect(pair + "function pass(p:owned<Pair>):origins<Pair,p>{return move(p);}"), [
        [0, 0, 0, false, false, [0]],
        [1, 0, 1, true, false, [1]],
    ]);
});

test("the receiver takes position zero and a result that is a loan has position zero", () => {
    const source = "class Cell { n:int32; constructor(){this.n=1;} " +
        "select(this:mut<Cell>, x:mut<int32>):mut<int32,this|x>{return x;} }";
    assert.deepEqual(inspect(source), [
        [0, 0, null, true, false, []],
        [0, 1, null, true, false, []],
    ]);
});

test("a hook can reach its own loan inside a nested owner and leaves its sibling alone", () => {
    const source = `class Guard {
        ref: borrow<int32>;
        constructor(n:int32) { this.ref=n; }
        @drop close(this:mut<Guard>):void { this.ref; }
    }
    class Outer {
        unrelated: borrow<int32, y>;
        guard: origins<Guard, x>;
        constructor(x:int32,y:int32) { this.guard=new Guard(x); this.unrelated=y; }
    }`;
    assert.deepEqual(inspect(source), [
        [0, 1, null, false, false, [0]],
        [1, 0, null, false, true, [1, 0]],
    ]);
});
