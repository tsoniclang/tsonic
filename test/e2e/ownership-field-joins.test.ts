import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

const packet = "class Packet { value:int32; constructor(value:int32){this.value=value;} }";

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
    const entry = program.entry(reader.use(reader.item(1)).entry()).value();
    return { ...reader, body: entry.body() };
}

test("a conditional field move is installed and both arms reinitialize it", () => {
    const first = body(packet + "function install(flag:boolean):int32{let item:Packet=new Packet(1);if(flag){const took=move(item.value);}item.value=2;return item.value;}");
    const write = first.use(first.child(first.child(first.body, 2), 0));
    assert.equal(write.kind(), "ConditionalFieldWrite");
    const both = body(packet + "function both(flag:boolean):int32{let item:Packet=new Packet(1);if(flag){const first=move(item.value);}else{const second=move(item.value);}item.value=2;return item.value;}");
    const again = both.use(both.child(both.child(both.body, 2), 0));
    assert.equal(again.kind(), "InitializeField");
});

test("partial field moves must be restored before return or scope exit", () => {
    refused(packet + "function early(flag:boolean):int32{let item:Packet=new Packet(1);if(flag){const took=move(item.value);return 0;}return item.value;}", "MOVE02");
    refused(packet + "function leave(flag:boolean):void{let item:Packet=new Packet(1);if(flag){const took=move(item.value);}}", "MOVE02");
    body(packet + "function paths(flag:boolean):int32{let item:Packet=new Packet(1);if(flag){const first=move(item.value);item.value=2;}else{{const second=move(item.value);item.value=2;}}return item.value;}");
    body(packet + "function direct():int32{let item:Packet=new Packet(1);const took=move(item.value);item.value=2;return item.value;}");
});
