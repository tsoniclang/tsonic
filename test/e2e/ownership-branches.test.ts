import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

function refused(text: string, code: string): void {
    const result = check(text + good);
    assert.equal(result.kind(), Rejected, text);
    assert.equal(result.diagnostics().at(0).code(), code, text);
}

function body(text: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Accepted, text);
    const program = result.program();
    const reader = observe(program);
    const entry = program.entry(reader.use(reader.item(0)).entry()).value();
    return { ...reader, body: entry.body() };
}

test("a conditional move rejects a later read and reinstallation is conditionally initialized", () => {
    refused("function readAfterMove(flag:boolean):int32{let value:int32=1;if(flag){const took=move(value);}return value;}", "LOCAL01");
    const reader = body("function restore(flag:boolean):int32{let value:int32=1;if(flag){const took=move(value);}value=2;return value;}");
    const write = reader.use(reader.child(reader.child(reader.body, 2), 0));
    assert.equal(write.kind(), "ConditionalLocalWrite");
    assert.equal(write.local().same(reader.child(reader.body, 0)), true);
});

test("moves on both paths reinitialize and a consumed const scalar cannot be read", () => {
    const reader = body("function both(flag:boolean):int32{let value:int32=1;if(flag){const first=move(value);}else{const second=move(value);}value=2;return value;}");
    const write = reader.use(reader.child(reader.child(reader.body, 2), 0));
    assert.equal(write.kind(), "InitializeLocal");
    assert.equal(write.local().same(reader.child(reader.body, 0)), true);
    refused("function scalar():int32{const value:int32=1;const taken=move(value);return value;}", "LOCAL01");
});
