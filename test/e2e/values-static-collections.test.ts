import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

const named = 'import {FixedArray,Fin} from "tsonic/collections";';

function accept(text: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Accepted, text);
    return result.program();
}

function refuse(text: string, cause: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Rejected, text);
    assert.throws(() => result.program());
    const findings = result.diagnostics();
    assert.equal(findings.at(0).code(), cause, text);
}

test("module constants evaluate Fin.from bounds and Fin<0> as boolean type tests", () => {
    const text = named + `
const zero:boolean=is<Fin<4>>(Fin.from<4>(0));
const three:boolean=is<Fin<4>>(Fin.from<4>(3));
const four:boolean=is<Fin<4>>(Fin.from<4>(4));
const empty:boolean=is<Fin<0>>(Fin.from<0>(0));
`;
    const program = accept(text);
    const { item, use } = observe(program);
    assert.equal(use(item(1)).constant().boolean(), true);
    assert.equal(use(item(2)).constant().boolean(), true);
    assert.equal(use(item(3)).constant().boolean(), false);
    assert.equal(use(item(4)).constant().boolean(), false);
});

test("a type test uses the Fin arm rather than an equal uint32 payload in a union", () => {
    const text = named + `
const arm:Fin<3>|Fin<4>|null=Fin.from<4>(0);
const lower:boolean=is<Fin<3>>(arm);
const exact:boolean=is<Fin<4>>(arm);
`;
    const program = accept(text);
    const { item, use } = observe(program);
    const arm = use(item(1)).constant();
    assert.equal(arm.kind(), "Fin");
    assert.equal(arm.index(), 0);
    assert.throws(() => arm.low());
    assert.equal(program.type(use(item(1)).type()).value().kind(), "Union");
    const active = program.type(arm.type()).value();
    assert.equal(active.kind(), "Fin");
    assert.equal(program.type(active.typeArgument(0)).value().staticLow(), 4);
    assert.equal(use(item(2)).constant().boolean(), false);
    assert.equal(use(item(3)).constant().boolean(), true);
});

test("module width and a closed generic extent require evaluation of Fin values", () => {
    const text = named + `
const width:uint32=4;
const wide:boolean=is<Fin<width>>(Fin.from<width>(3));
function bounded<N extends comptime<uint32>>():boolean{return comptime(is<Fin<N>>(Fin.from<N>(0)));}
const generic:boolean=bounded<4>();
const empty:boolean=bounded<0>();
`;
    const program = accept(text);
    const { item, use } = observe(program);
    assert.equal(use(item(2)).constant().boolean(), true);
    assert.equal(use(item(4)).constant().boolean(), true);
    assert.equal(use(item(5)).constant().boolean(), false);
});

test("a runtime parameter inside an explicit comptime request is rejected with CONST03", () => {
    refuse(named + "function run(value:uint32):boolean{return comptime(is<Fin<4>>(Fin.from<4>(value)));}", "CONST03");
});

test("module constants classify fixed arrays by element and extent", () => {
    const program = accept(named +
        "function classify(value:FixedArray<int32,1>|FixedArray<boolean,1>):boolean{return is<FixedArray<int32,1>>(value);}" +
        "function classifyExtent(value:FixedArray<int32,1>|FixedArray<int32,2>):boolean{return is<FixedArray<int32,1>>(value);}" +
        "const flagged:boolean=classify(new FixedArray<boolean,1>(false));" +
        "const numbered:boolean=classify(new FixedArray<int32,1>(7));" +
        "const pair:boolean=classifyExtent(new FixedArray<int32,2>(2,3));" +
        "const single:boolean=classifyExtent(new FixedArray<int32,1>(4));");
    const { item, use } = observe(program);
    assert.equal(use(item(3)).constant().boolean(), false);
    assert.equal(use(item(4)).constant().boolean(), true);
    assert.equal(use(item(5)).constant().boolean(), false);
    assert.equal(use(item(6)).constant().boolean(), true);
});

test("module constants classify through a static extent parameter and delayed definition", () => {
    const program = accept(named +
        "function classifyWidth<N extends comptime<uint32>>(value:FixedArray<int32,N>|FixedArray<boolean,N>):boolean{return is<FixedArray<int32,N>>(value);}" +
        "const flagged:boolean=classifyWidth<extent>(new FixedArray<boolean,extent>(true,false));" +
        "const numbered:boolean=classifyWidth<1>(new FixedArray<int32,1>(9));" +
        "const extent:uint32=2;");
    const { item, use } = observe(program);
    assert.equal(use(item(2)).constant().boolean(), false);
    assert.equal(use(item(3)).constant().boolean(), true);
});

test("only initialized active payloads leave a required evaluation", () => {
    const program = accept(named + `
const large = new FixedArray<uint64,4294967295>();
const empty = new FixedArray<Fin<0>,0>();
const nested = new FixedArray<Fin<4>|null,3>(Fin.from<4>(3), Fin.from<4>(4), null);
const numbers = comptime(new FixedArray<uint64,2>(0,9007199254740993));`);
    const { item, use } = observe(program);
    const large = use(item(1)).constant();
    assert.equal(large.kind(), "FixedArray");
    assert.equal(large.count(), 4294967295);
    const last = large.at(4294967294);
    assert.equal(last.kind(), "UInt64");
    assert.equal(last.low(), 0);
    assert.equal(last.high(), 0);
    assert.equal(last.type().same(program.type(large.type()).value().typeArgument(0)), true);
    assert.throws(() => large.at(4294967295));
    const empty = use(item(2)).constant();
    assert.equal(empty.count(), 0);
    assert.throws(() => empty.at(0));
    const nested = use(item(3)).constant();
    assert.equal(nested.at(0).index(), 3);
    assert.equal(nested.at(1).kind(), "Absence");
    assert.equal(nested.at(2).type().same(nested.at(1).type()), true);
    assert.throws(() => nested.at(1).index());
    const numbers = use(item(4)).constant();
    assert.equal(numbers.at(1).low(), 1);
    assert.equal(numbers.at(1).high(), 2097152);
});
