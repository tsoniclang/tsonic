import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, observe } from "../fixtures/consumer.ts";

const touch = "function touch(value:mut<int32>):void{}";

test("contextual and written exclusive inputs permit replacement and reborrowing", () => {
    for (const head of ["value", "(value:mut<int32>)"]) {
        const text = touch + "export function main():void{const run:(value:mut<int32>)=>void="
            + head + "=>{value=2;touch(value);};}";
        const result = check(text);
        assert.equal(result.kind(), Accepted, text);
        const program = result.program();
        const { child, use } = observe(program);
        const body = program.entry(program.root().entry()).value().body();
        const arrow = child(child(body, 0), 2);
        const parameter = child(arrow, 0);
        const block = child(arrow, 1);
        const write = use(child(child(block, 0), 0));
        assert.equal(write.kind(), "ReplaceLocal");
        assert.equal(write.local().same(parameter), true);
        const call = use(child(child(block, 1), 0));
        assert.equal(call.argumentAccess(0), "MutArgument");
        assert.equal(use(call.argumentAt(0)).local().same(parameter), true);
    }
});

test("read and exclusive grants on arrow parameters do not grant ownership", () => {
    for (const [type, expression, code] of [
        ["int32", "value=2", "ACCESS01"],
        ["int32", "touch(value)", "ACCESS01"],
        ["int32", "move(value)", "MOVE01"],
        ["mut<int32>", "move(value)", "MOVE01"],
    ] as const) {
        for (const head of ["value", "(value:" + type + "):void"]) {
            const text = touch + "export function main():void{const run:(value:" + type + ")=>void="
                + head + "=>{" + expression + ";};}";
            const result = check(text);
            assert.equal(result.kind(), Rejected, text);
            assert.equal(result.diagnostics().count(), 1);
            assert.equal(result.diagnostics().at(0).code(), code);
            assert.equal(result.diagnostics().at(0).span().start(), text.lastIndexOf("value"));
        }
    }
});
