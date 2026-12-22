import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

test("contextual and reserved property names select their declarations independent of escape spelling", () => {
    const source = `class Cell {
        readonly class:int32;
        constructor(){this.class=1;}
        public readonly():int32{return this.cl\\u0061ss;}
        static
        default():int32{return 1;}
    }
    interface Required { default():int32; }
    export function main():void{new Cell().readonly(); Cell.def\\u0061ult();}`;
    const result = check(source);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { item, child, use } = observe(program);
    const field = child(item(0), 1);
    const method = child(item(0), 3);
    const shared = child(item(0), 4);
    const body = program.entry(program.root().entry()).value().body();
    const memberBody = program.entry(use(method).entry()).value().body();
    assert.equal(use(child(child(memberBody, 0), 0)).declaration().same(use(field).declaration()), true);
    assert.equal(use(child(child(body, 0), 0)).declaration().same(use(method).declaration()), true);
    assert.equal(use(child(child(body, 1), 0)).declaration().same(use(shared).declaration()), true);
    assert.equal(program.declaration(use(child(item(1), 1)).declaration()).value().name(), "default");
});

test("member spellings do not relax reserved lexical names, malformed modifiers or constructor positions", () => {
    for (const invalid of [
        "function test(cl\\u0061ss:int32):void{}",
        "function test():void{const default=1;}",
        "class View{constructor:int32;}",
        "class View{p\\u0075blic read():int32{return 1;}}",
        "class View{private /*\n*/ read():int32{return 1;}}",
        "class View{readonly /*\n*/ field:int32;}",
        "class View{static [class.add](a:View,b:View):int32{return 1;}}",
    ]) {
        const result = check(invalid + good);
        assert.equal(result.kind(), Rejected, invalid);
        assert.throws(() => result.program());
    }
});
