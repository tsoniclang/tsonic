import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

test("written and contextual arrow inputs retain distinct slots, lexical binding and grants", () => {
    const text = `export function main():void {
        const first = (left:int32, right:mut<int32>):int32 => right;
        const second: (left:int32, right:mut<int32>) => int32 = (left,right) => right;
        const nested: (same:int32) => int32 = same => {
            const inner: (same:int32) => int32 = same => same;
            return same;
        };
    }`;
    const result = check(text);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { child, use } = observe(program);
    assert.equal(program.entries().count(), 1);
    const body = program.entry(program.root().entry()).value().body();
    const first = child(child(body, 0), 1);
    const second = child(child(body, 1), 2);
    assert.equal(use(first).type().same(use(second).type()), true);
    for (const [arrow, resultSlot] of [[first, 3], [second, 2]] as const) {
        const signature = program.type(use(arrow).type()).value();
        assert.equal(use(arrow).kind(), "Closure");
        for (const slot of [0, 1]) {
            const parameter = child(arrow, slot);
            const input = use(parameter);
            const name = use(child(parameter, 0));
            assert.equal(input.kind(), "ArrowParameter");
            assert.equal(name.kind(), "ArrowParameterName");
            for (const site of [input, name]) {
                assert.equal(site.parameterPosition(), slot);
                assert.equal(site.local().same(parameter), true);
                assert.equal(site.type().same(signature.parameterType(slot)), true);
            }
            assert.equal(signature.parameterAccess(slot), slot === 0 ? "ReadArgument" : "MutArgument");
        }
        const read = use(child(arrow, resultSlot));
        assert.equal(read.kind(), "LocalCopy");
        assert.equal(read.local().same(child(arrow, 1)), true);
        assert.equal(read.type().same(signature.parameterType(1)), true);
    }
    const outer = child(child(body, 2), 2);
    const block = child(outer, 1);
    const inner = child(child(block, 0), 2);
    assert.equal(child(outer, 0).same(child(inner, 0)), false);
    assert.equal(use(child(inner, 1)).local().same(child(inner, 0)), true);
    assert.equal(use(child(child(block, 1), 0)).local().same(child(outer, 0)), true);
});

test("an initialized parameter, local and enclosing arrow input retain their actual lexical roots", () => {
    for (const [source, form] of [
        ["function mark(outer:int32):void{const inner=():int32=>outer;}", "Parameter"],
        ["function mark():void{const outer=1; const inner=():int32=>outer;}", "Const"],
        ["function mark():void{const inner:(slot:int32)=>()=>int32=outer=>()=>outer;}", "ArrowParameter"],
    ] as const) {
        const result = check(source + good);
        assert.equal(result.kind(), Accepted, source);
        const program = result.program();
        const { item, child, use, unit } = observe(program);
        const body = program.entry(use(item(0)).entry()).value().body();
        const binding = child(body, form === "Const" ? 1 : 0);
        const initializer = child(binding, form === "ArrowParameter" ? 2 : 1);
        const arrow = form === "ArrowParameter" ? child(initializer, 1) : initializer;
        const root = form === "ArrowParameter" ? child(initializer, 0)
            : form === "Parameter" ? child(item(0), 1) : child(body, 0);
        const occurrence = child(arrow, form === "ArrowParameter" ? 0 : 1);
        assert.equal(unit.node(root).value().kind(), form);
        const closure = use(arrow);
        assert.equal(closure.captureCount(), 1);
        assert.equal(closure.captureUseCount(), 1);
        assert.equal(closure.captureGrant(0), "Read");
        assert.equal(closure.captureWrites(0), false);
        assert.equal(closure.captureDepth(0), 0);
        assert.equal(closure.captureRoot(0).same(root), true);
        assert.equal(closure.captureSite(0).same(occurrence), true);
        assert.equal(closure.captureOccurrence(0).same(occurrence), true);
        assert.equal(closure.captureSlot(0), 0);
        assert.throws(() => closure.captureRoot(1), RangeError);
        if (form === "ArrowParameter") assert.equal(use(initializer).captureCount(), 0);
    }
});

test("later locals still shadow earlier names and cannot be captured before initialization", () => {
    for (const source of [
        "function mark():void{const inner=():int32=>outer; const outer=1;}",
        "function mark(outer:int32):void{{const inner=():int32=>outer; const outer=1;}}",
    ]) {
        const result = check(source + good);
        assert.equal(result.kind(), Rejected);
        assert.equal(result.diagnostics().count(), 1);
        const issue = result.diagnostics().at(0);
        assert.equal(issue.code(), "LOCAL01");
        assert.equal(issue.span().start(), source.indexOf("=>outer") + 2);
        assert.equal(issue.related().at(0).span().start(), source.indexOf("outer=1"));
    }
});

test("a receiver field captures the actual method root and projected site, not a fictitious parameter", () => {
    const member = "class Box{value:int32;constructor(){this.value=1;}read(this:Box):void{const get=():int32=>this.value;}}";
    const result = check(member + good);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { child, use, item } = observe(program);
    const method = child(item(0), 3);
    const body = program.entry(use(method).entry()).value().body();
    const arrow = child(child(body, 0), 1);
    const projection = child(arrow, 1);
    const closure = use(arrow);
    assert.equal(closure.captureCount(), 1);
    assert.equal(closure.captureRoot(0).same(method), true);
    assert.equal(closure.captureSite(0).same(projection), true);
    assert.equal(closure.captureDepth(0), 1);
    assert.equal(closure.captureOccurrence(0).same(child(projection, 0)), true);
    assert.equal(closure.captureGrant(0), "Read");
    const free = check("function outside():void {const task=():void=>{this;};}" + good);
    assert.equal(free.kind(), Rejected);
    assert.equal(free.diagnostics().at(0).code(), "FIELD03");
});
