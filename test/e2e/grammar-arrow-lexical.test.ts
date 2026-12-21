import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "@tsonic/host";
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

test("outer runtime bindings cannot be mistaken for arrow locals", () => {
    for (const [source, origin, marker] of [
        ["function mark(outer:int32):void{const inner=():int32=>outer;}", "outer:int32", "outer:int32"],
        ["function mark():void{const outer=1; const inner=():int32=>outer;}", "outer", "outer=1"],
        ["function mark():void{const inner=():int32=>outer; const outer=1;}", "outer", "outer=1"],
        ["function mark():void{const inner:(slot:int32)=>()=>int32=outer=>()=>outer;}", "outer", "outer=>"],
    ] as const) {
        const result = check(source + good);
        assert.equal(result.kind(), Rejected);
        assert.equal(result.diagnostics().count(), 1);
        const issue = result.diagnostics().at(0);
        assert.equal(issue.code(), "ARROW02");
        assert.equal(issue.span().start(), source.indexOf("=>outer") + 2);
        assert.equal(issue.related().count(), 1);
        const site = issue.related().at(0).span();
        assert.equal(source.slice(site.start(), site.end()), origin);
        assert.equal(site.start(), source.indexOf(marker));
    }
});

test("only a real receiver would be a capture", () => {
    const member = "class Box{value:int32;constructor(){this.value=1;}read(this:Box):void{const get=():int32=>this.value;}}";
    const result = check(member + good);
    assert.equal(result.kind(), Rejected);
    const issue = result.diagnostics().at(0);
    assert.equal(issue.code(), "ARROW02");
    assert.equal(issue.span().start(), member.lastIndexOf("this.value"));
    assert.equal(issue.related().at(0).span().start(), member.indexOf("this:Box"));
    const free = check("function outside():void {const task=():void=>{this;};}" + good);
    assert.equal(free.kind(), Rejected);
    assert.equal(free.diagnostics().at(0).code(), "FIELD03");
});
