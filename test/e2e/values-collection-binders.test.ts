import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

const collections = 'import {FixedArray,Fin} from "tsonic/collections";';

test("an extent is one typed term across array, index and forwarded static arguments", () => {
    const text = collections + `
const four:uint32=4;
function keep<N extends comptime<uint32>>(items:FixedArray<float32,N>,index:Fin<N>):void{}
function run(items:FixedArray<float32,four>,index:Fin<4>,more:FixedArray<float32,8>,other:Fin<8>):void{
    const local:uint32=4;
    keep<4>(items,index);
    keep<local>(items,index);
    keep<four>(items,index);
    keep<8>(more,other);
}`;
    const result = check(text + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { use, item, child } = observe(program);
    const definition = item(2);
    const template = program.use(definition, program.contexts(definition).value().at(0)).value();
    const run = program.entry(use(item(3)).entry()).value();
    const node = (slot: number) => child(child(run.body(), slot), 0);
    const explicit = (slot: number) => use(child(child(node(slot), 1), 0));
    const first = use(node(1));
    const last = use(node(4));
    assert.equal(first.entry().same(use(node(2)).entry()), true);
    assert.equal(first.entry().same(use(node(3)).entry()), true);
    assert.equal(first.entry().same(last.entry()), false);
    assert.equal(explicit(2).local().same(child(run.body(), 0)), true);
    assert.equal(explicit(3).declaration().same(use(item(1)).declaration()), true);
    for (const slot of [1, 2, 3, 4]) {
        assert.equal(explicit(slot).kind(), "StaticArgument");
        assert.equal(explicit(slot).type().same(use(node(slot)).typeArgument(0)), true);
    }
    for (const [slot, selected] of [template, first, last].entries()) {
        const signature = program.type(selected.callableType()).value();
        const array = program.type(signature.parameterType(0)).value();
        const index = program.type(signature.parameterType(1)).value();
        assert.equal(array.kind(), "FixedArray");
        assert.equal(array.typeArgumentCount(), 2);
        assert.equal(program.type(array.typeArgument(0)).value().kind(), "Float32");
        assert.equal(index.kind(), "Fin");
        assert.equal(index.typeArgumentCount(), 1);
        const term = array.typeArgument(1);
        assert.equal(index.typeArgument(0).same(term), true);
        const extent = program.type(term).value();
        const domain = extent.staticDomain();
        assert.ok(domain);
        assert.equal(program.type(domain).value().kind(), "UInt32");
        if (slot === 0) {
            assert.equal(extent.kind(), "Variable");
            assert.equal(extent.variableOwner().same(template.declaration()), true);
        } else {
            assert.equal(extent.kind(), "StaticValue");
            assert.equal(extent.staticLow(), slot === 1 ? 4 : 8);
            assert.equal(extent.staticHigh(), 0);
            assert.equal(program.entry(selected.entry()).value().typeArgument(0).same(term), true);
        }
    }
});

test("array and index slots require the declared arity and an exact static uint32", () => {
    for (const [source, code] of [
        ["type Bad=FixedArray<float32>;", "SIG03"],
        ["type Bad=Fin<4,8>;", "SIG03"],
        ["type Bad=FixedArray<float32,-1>;", "KIND03"],
        ["type Bad=Fin<true>;", "KIND03"],
        ["type Bad=Fin<4294967296>;", "KIND03"],
        ["type Bad=FixedArray<void,0>;", "SIG01"],
        ["type Test<F extends typefn<1>>=F<int32>;type Bad=Test<Fin>;", "KIND02"],
        ["function f(x:Fin<4>):void{let n=uint32(4);const z:Fin<n>=x;}", "KIND03"],
        ["const width:int32=4;type Bad=FixedArray<float32,width>;", "KIND03"],
        ["const width:boolean=true;type Bad=Fin<width>;", "KIND03"],
        ["function run(width:uint32):void{is<Fin<width>>(width);}", "KIND03"]
    ] as const) {
        const result = check(collections + source + good);
        assert.equal(result.kind(), Rejected, source);
        assert.equal(result.diagnostics().at(0).code(), code, source);
    }
});
