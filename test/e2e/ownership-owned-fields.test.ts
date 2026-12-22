import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good } from "../fixtures/consumer.ts";

const packet = "class Packet { value:int32; sibling:int32; constructor(value:int32){this.value=value;this.sibling=0;} }";

function accepted(text: string): void {
    const result = check(text + good);
    assert.equal(result.kind(), Accepted, text);
}

function refused(text: string, code: string): void {
    const result = check(text + good);
    assert.equal(result.kind(), Rejected, text);
    const diagnostics = result.diagnostics();
    assert.equal(diagnostics.count(), 1, text);
    assert.equal(diagnostics.at(0).code(), code, text);
}

test("an owned formal permits partial field extraction, sibling use and whole transfer after restoration", () => {
    const formal = packet + "function drain(packet: owned<Packet>):Packet {const taken=move(packet.value);const sibling=packet.sibling;packet.value=taken;return move(packet);}";
    accepted(formal);
    const receiver = "class Packet { value:int32; sibling:int32; constructor(value:int32){this.value=value;this.sibling=0;}" +
        " take(this: owned<Packet>):Packet {const taken=move(this.value);const sibling=this.sibling;this.value=taken;return move(this);} }" +
        "function relay(packet: owned<Packet>):Packet {return move(packet).take();}";
    accepted(receiver);
});

test("an open owned field rejects exits and faults with MOVE02 while borrowed formals reject extraction with MOVE01", () => {
    refused(packet + "function early(packet: owned<Packet>, flag:boolean):int32 {const taken=move(packet.value);if(flag){return 0;}packet.value=taken;return packet.sibling;}", "MOVE02");
    const fault = packet + "function risky(packet: owned<Packet>, divisor:int32):int32 {const taken=move(packet.value);const result=packet.sibling/divisor;packet.value=taken;return result+packet.value;}" + good;
    const faulty = check(fault);
    assert.equal(faulty.kind(), Rejected);
    const errors = faulty.diagnostics();
    assert.equal(errors.count(), 1);
    const error = errors.at(0);
    assert.equal(error.code(), "MOVE02");
    const related = error.related().at(0).span();
    assert.equal(fault.slice(related.start(), related.end()), "value");
    const span = error.span();
    assert.equal(fault.slice(span.start(), span.end()), "packet.sibling/divisor");
    refused(packet + "function plain(packet: Packet):int32 {return move(packet.value);}", "MOVE01");
    refused(packet + "function borrowed(packet: mut<Packet>):int32 {return move(packet.value);}", "MOVE01");
});
