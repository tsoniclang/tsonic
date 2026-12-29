import assert from "node:assert/strict";
import { test } from "node:test";

function orders(first, second) {
    return [first + second, second + first];
}

function overloadSelectionTests(client, check, accepted) {
    test("domain, exact match and a later dominant signature win in either order", () => {
        for (const signatures of orders(
            "function pick(n:int16):boolean{return true;}",
            "function pick(n:int32):int32{return n;}",
        )) {
            const text = signatures + "export function run():int32{return pick(128);}";
            assert.equal(client().instanceCount(accepted(check({ "entry.ts": text }))), 2);
        }
        for (const signatures of orders(
            "function pick(a:boolean,b:string|boolean):boolean{return true;}",
            "function pick(a:boolean|string,b:string):string{return b;}",
        )) {
            const exact = "function pick(a:boolean,b:string):int32{return 42;}";
            const run = 'export function run():int32{return pick(true,"hi");}';
            for (const family of orders(signatures, exact)) {
                assert.equal(client().instanceCount(accepted(check({ "entry.ts": family + run }))), 2);
            }
            const text = signatures + run;
            const result = check({ "entry.ts": text });
            assert.equal(result.assembly, null);
            assert.deepEqual(
                result.diagnostics.map(d => [d.code, d.site.start, d.related[0].start]),
                [["CALL04", text.lastIndexOf("pick"), signatures.lastIndexOf("pick")]],
            );
        }
    });

    test("a failed equation and an arity mismatch disappear with their trials", () => {
        const family = `
            function pick<T>(a:T,b:T):boolean{return false;}
            function pick(a:boolean):boolean{return false;}
            function pick(a:boolean,b:string):int32{return 42;}
        `;
        const text = family + 'export function run():int32{return pick(true,"hi");}';
        assert.equal(client().instanceCount(accepted(check({ "entry.ts": text }))), 2);
        const result = check({ "entry.ts": family + "export function run():void{pick();}" });
        assert.equal(result.assembly, null);
        assert.deepEqual(
            result.diagnostics.map(d => d.code),
            ["CALL02"],
        );
    });
}

function overloadSpecializationTests(client, check, accepted) {
    test("specialization keeps the open winner while the same closed call has a tie", () => {
        for (const family of orders(
            'function describe<T>(value:T):string{return "generic";}',
            'function describe(value:int32):string{return "integer";}',
        )) {
            const open =
                family +
                "function display<T>(value:T):string{return describe(value);}" +
                "export function run():string{return display<int32>(42);}";
            assert.equal(client().instanceCount(accepted(check({ "entry.ts": open }))), 3);
            const closed = family + "export function run():string{return describe(int32(42));}";
            const result = check({ "entry.ts": closed });
            assert.equal(result.assembly, null);
            assert.deepEqual(
                result.diagnostics.map(d => [d.code, d.site.start, d.related[0].start]),
                [["CALL04", closed.lastIndexOf("describe"), family.lastIndexOf("describe")]],
            );
        }
    });

    test("a static argument with two applicable domains has no runtime position to break a tie", () => {
        const text = `
            function pick<N extends comptime<int32>>():int32{return N;}
            function pick<N extends comptime<uint32>>():uint32{return N;}
            export function run():void{pick<3>();}
        `;
        const result = check({ "entry.ts": text });
        assert.equal(result.assembly, null);
        assert.deepEqual(
            result.diagnostics.map(d => d.code),
            ["CALL04"],
        );
    });
}

export function checkOverloads(client, check, accepted) {
    overloadSelectionTests(client, check, accepted);
    overloadSpecializationTests(client, check, accepted);
}
