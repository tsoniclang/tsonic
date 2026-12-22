import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, Rejected } from "../reader/client.mjs";
import { check, evaluation, good, observe } from "../fixtures/consumer.ts";

const integer = "function choose(op:(i:int32)=>int32):int32{return op(1);}";
const boolean = "function choose(op:(b:boolean)=>boolean):boolean{return op(true);}";
const families = [integer + boolean, boolean + integer];

test("only the body-compatible signature, its parameter identity and its source entry survive", () => {
    for (const family of families) {
        const result = check(family + `
            function run():void {
                choose(input=>input+int32(1));
                choose(input=>!input);
                choose(input=>{while(true){return input+int32(1);}});
                choose(input=>{return true;});
            }` + good);
        assert.equal(result.kind(), Accepted);
        const program = result.program();
        const { item, child, use } = observe(program);
        const body = program.entry(use(item(2)).entry()).value().body();
        const position = family.startsWith(integer) ? 0 : 1;
        for (const [slot, selected, kind] of [[0, position, "Int32"], [1, 1 - position, "Boolean"],
            [2, position, "Int32"], [3, 1 - position, "Boolean"]] as const) {
            const call = use(child(child(body, slot), 0));
            const expected = use(item(selected)).entry();
            assert.equal(call.kind(), "SourceCall");
            assert.equal(call.entry().same(expected), true);
            const signature = program.entry(expected).value().callableType();
            assert.equal(call.callableType().same(signature), true);
            const arrow = call.argumentAt(0);
            assert.equal(use(arrow).kind(), "Closure");
            assert.equal(use(arrow).type().same(program.type(signature).value().parameterType(0)), true);
            const parameter = child(arrow, 0);
            assert.equal(use(parameter).type().same(call.type()), true);
            assert.equal(program.type(call.type()).value().kind(), kind);
            if (slot < 2) assert.equal(use(child(child(arrow, 1), 0)).local().same(parameter), true);
        }
    }
});

test("body incompatibility and exact ties are distinct; a desired result cannot select a winner", () => {
    for (const family of families) {
        for (const [type, arrow, code] of [
            ["int32", "input=>input", "CALL04"],
            ["boolean", "input=>input", "CALL04"],
            ["boolean", "input=>input+int32(1)", "BODY02"],
            ["int32", "input=>input/true", "CALL03"],
            ["int32", "input=>{if(false)return input;}", "CALL03"],
            ["int32", "input=>missing(input)", "CALL03"],
        ] as const) {
            const result = check(family + "function run():" + type + "{return choose(" + arrow + ");}" + good);
            assert.equal(result.kind(), Rejected, arrow);
            assert.equal(result.diagnostics().count(), 1, arrow);
            assert.equal(result.diagnostics().at(0).code(), code, arrow);
            assert.throws(() => result.program());
        }
    }
});

test("a nested request in a loop retries only in the actual lexical context", () => {
    for (const family of families) {
        const result = check(family + `
            function run():int32 {
                return choose(input=>{while(true){return choose(input=>input+int32(1));}});
            }` + good);
        assert.equal(result.kind(), Accepted);
        const program = result.program();
        const { child, use, item } = observe(program);
        const body = program.entry(use(item(2)).entry()).value().body();
        const outerCall = use(child(child(body, 0), 0));
        const outer = outerCall.argumentAt(0);
        const loop = child(child(outer, 1), 0);
        const innerCall = use(child(child(child(loop, 1), 0), 0));
        assert.equal(innerCall.entry().same(outerCall.entry()), true);
        const inner = innerCall.argumentAt(0);
        const read = use(child(child(inner, 1), 0));
        assert.equal(read.local().same(child(inner, 0)), true);
        assert.equal(read.local().same(child(outer, 0)), false);
    }
});

test("work cuts in a losing trial and its retries are terminal with no speculative diagnostic allowance", () => {
    const text = boolean + integer + "function use():int32{return choose(i=>i+int32(1));}" + good;
    const arrow = "i=>i+int32(1)";
    const block = "{return choose(" + arrow + ");}";
    const attempts: number[] = [];
    const retries: number[] = [];
    for (let cap = 0; cap < 1000; cap += 1) {
        const result = check(text, new ProjectLimits(1, text.length, 50, 0, 100, cap, 0xffff_ffff, evaluation));
        if (result.kind() === Accepted) break;
        assert.equal(result.kind(), Limited);
        assert.throws(() => result.program());
        const issue = result.limit();
        assert.equal(issue.dimension(), "work");
        assert.equal(issue.ceiling(), cap);
        assert.ok(issue.used() <= cap && issue.used() + issue.requested() > cap);
        const span = issue.site().span();
        assert.ok(span);
        const slice = text.slice(span.start(), span.end());
        if (slice === arrow && issue.requested() === 8) {
            assert.equal(issue.site().operation(), "candidate");
            attempts.push(cap);
        }
        if (slice === block && issue.requested() === 12) {
            assert.equal(issue.site().operation(), "bodies");
            retries.push(cap);
        }
    }
    assert.equal(attempts.length, 16);
    assert.equal(retries.length, 24);
    assert.equal(check(text, new ProjectLimits(1, text.length, 50, 0, 100, 1000, 0xffff_ffff, evaluation)).kind(), Accepted);
});

test("an incompatible body cannot win by preferring another operand's default", () => {
    const primary = "function run(op:(x:int32)=>int32, n:int32):int32{return op(1);}";
    const alternative = "function run(op:(x:boolean)=>boolean, n:int8):boolean{return op(true);}";
    for (const family of [primary + alternative, alternative + primary]) {
        const result = check(family + "function use():boolean{return run(x=>!x,1);}" + good);
        assert.equal(result.kind(), Accepted);
        const program = result.program();
        const { child, use, item } = observe(program);
        const body = program.entry(use(item(2)).entry()).value().body();
        const call = use(child(child(body, 0), 0));
        assert.equal(program.type(use(call.argumentAt(1)).type()).value().kind(), "Int8");
        assert.equal(program.type(call.type()).value().kind(), "Boolean");
    }
});

test("a losing callback cannot demand an entry for its own generic call", () => {
    for (const family of families) {
        const result = check(family + "function sink<T>(value:T):void{}" +
            "function run():boolean{return choose(input=>{sink(input);return !input;});}" + good);
        assert.equal(result.kind(), Accepted);
        const program = result.program();
        const { child, use, item } = observe(program);
        const body = program.entry(use(item(3)).entry()).value().body();
        const arrow = use(child(child(body, 0), 0)).argumentAt(0);
        const sink = use(child(child(child(arrow, 1), 0), 0));
        assert.equal(program.type(sink.typeArgument(0)).value().kind(), "Boolean");
        assert.equal(program.entries().count(), 5);
        const matches = [];
        for (let index = 0; index < program.entries().count(); index += 1) {
            const ref = program.entries().at(index);
            if (program.entry(ref).value().functionNode().same(item(2))) matches.push(ref);
        }
        assert.equal(matches.length, 1);
        const selected = matches.at(0);
        assert.ok(selected);
        assert.equal(sink.entry().same(selected), true);
        assert.equal(program.entry(selected).value().typeArgument(0).same(sink.typeArgument(0)), true);
    }
});

test("nested trials do not reuse a result under a differently typed enclosing parameter", () => {
    for (const family of families) {
        const source = family + "function run():int32{return choose(x=>choose(y=>y+x));}" + good;
        const result = check(source);
        assert.equal(result.kind(), Accepted);
        const program = result.program();
        const { item, child, use } = observe(program);
        const body = program.entry(use(item(2)).entry()).value().body();
        const outerCall = use(child(child(body, 0), 0));
        const outer = outerCall.argumentAt(0);
        const innerCall = use(child(outer, 1));
        const inner = innerCall.argumentAt(0);
        const integerChoice = use(item(family.startsWith(integer) ? 0 : 1)).entry();
        assert.equal(outerCall.entry().same(integerChoice), true);
        assert.equal(innerCall.entry().same(integerChoice), true);
        assert.equal(use(outer).captureCount(), 0);
        assert.equal(use(inner).captureCount(), 1);
        assert.equal(use(inner).captureRoot(0).same(child(outer, 0)), true);
        assert.equal(use(inner).captureOccurrence(0).same(child(child(inner, 1), 1)), true);
        assert.equal(use(child(child(inner, 1), 0)).local().same(child(inner, 0)), true);
    }
});

test("unexecuted source calls cannot decide a conditional return or suppress the winner's failure", () => {
    const prefix = integer + boolean + "function yes():boolean{return true;}function no():boolean{return false;}" +
        "function run():void{choose(x=>{";
    for (const [body, expected] of [
        ["if(comptime(true))return x+int32(1);", Accepted],
        ["if(comptime(false))return x+int32(1);", "CALL03"],
        ["if(comptime(yes()))return x+int32(1);", Accepted],
        ["if(comptime(no()))return x+int32(1);", "BODY01"],
        ["if(comptime(no()))return x;", "CALL04"],
        ["if(comptime(yes())){}", "CALL03"],
        ["const enabled=comptime(yes());if(enabled)return x+int32(1);", Accepted],
        ["while(true){if(comptime(no()))break;return x+int32(1);}", Accepted],
        ["for(;;){if(comptime(no()))break;break;}", "CALL03"],
        ["for(;;){if(comptime(no()))break;while(true){break;}break;}", "CALL03"],
    ] as const) {
        const result = check(prefix + body + "});}" + good);
        if (expected === Accepted) assert.equal(result.kind(), Accepted, body);
        else {
            assert.equal(result.kind(), Rejected, body);
            assert.equal(result.diagnostics().count(), 1, body);
            assert.equal(result.diagnostics().at(0).code(), expected, body);
        }
    }
});

test("lexically independent nested trials do not expand the full binary tree", () => {
    const depth = 32;
    const text = integer + boolean + "function run():int32{return " + "choose(x=>".repeat(depth)
        + "x+int32(1)" + ")".repeat(depth) + ";}" + good;
    const limits = new ProjectLimits(1, text.length, 10000, 0, 1000, 1000000, 1000, evaluation);
    assert.equal(check(text, limits).kind(), Accepted);
});
