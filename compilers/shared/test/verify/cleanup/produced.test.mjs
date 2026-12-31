import assert from "node:assert/strict";
import test from "node:test";
import { compileClient } from "../../../bootstrap/client.mjs";

const client = await compileClient("test/verify/cleanup/produced.tsonic.ts");
const source = text => client.publish(Buffer.from(text));

test("addition publishes a checked body from source", () => {
    assert.equal(source("export function add(a: int32, b: int32): int32 { return a + b; }"), "ok");
});

test("the producer publishes a loop with an error, suspension and finalizer", () => {
    assert.equal(
        source(`
import { drop } from "lang:classes";
class Ticket {
    n: int32;
    constructor() { this.n = 1; }
    @drop drop(this: mut<Ticket>): void { this.n = 0; }
}
function more(): boolean { return true; }
function check(): void { throw new Error("check"); }
async function tick(): Task<void> { throw new Error("tick"); }
function record(): void {}
export async function run(ticket: owned<Ticket>): Task<void> {
    try {
        while (more()) {
            check();
            await tick();
        }
    } finally {
        record();
    }
}`),
        "ok",
    );
});

test("the backing of a loan stored in a record remains in the waiting frame", () => {
    assert.equal(
        source(`
class View {
    n: borrow<int32,x>;
    constructor(x:int32) { this.n=x; }
}
async function pause(): Task<int32> { return 2; }
export async function read(x:int32):Task<int32> {
    const v = new View(x);
    const n = await pause();
    return v.n + n;
}`),
        "ok",
    );
});

test("a shared inner finalizer resumes the caller that entered the outer finalizer", () => {
    assert.equal(
        source(`
export function run(c: boolean): int32 {
    try { if (c) return 1; throw new Error("other"); }
    finally {
        try { if (c) throw new Error("replacement"); }
        finally { let local = 3; }
    }
}`),
        "ok",
    );
});

test("a continue displaced by an unconditional throw still names the update phase", () => {
    assert.equal(
        source(`
export function run(): int32 {
    for (let i = 0; i < 3; i += 1) {
        try { continue; } finally { throw new Error("step"); }
    }
    return 1;
}`),
        "ok",
    );
});
