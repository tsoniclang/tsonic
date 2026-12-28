import { drop } from "lang:classes";
import { Atomic } from "lang:threads";
import { Sendable } from "lang:capabilities";
import { once } from "lang:ownership";

import { pooled, spawn } from "common:threads";

function reverse(bytes: owned<uint8[]>): uint8[] {
    let output: uint8[] = [];
    for (let i = bytes.count; i > 0; i -= 1) output.add(bytes[i - 1]);
    return move(output);
}

function fail(message: owned<string>): uint32 {
    throw new Error(message);
}

function consume(bytes: owned<uint8[]>): void {
    if (bytes.count !== 2) throw new Error("empty work");
}

class Token {
    private readonly released: Shared<Atomic<int32>>;

    constructor(released: owned<Shared<Atomic<int32>>>) {
        this.released = move(released);
    }

    @drop
    release(this: mut<Token>): void {
        this.released.value.store(this.released.value.load() + 1);
    }
}

function discard(job: owned<once<() => void> & Sendable>): void {}
function unexpected(token: owned<Token>): void { throw new Error("discarded job ran"); }

function unstarted(): void {
    const released = new Shared<Atomic<int32>>(new Atomic<int32>(0));
    const token = new Token(copy(released));
    discard(() => unexpected(move(token)));
    if (released.value.load() !== 1) throw new Error("unstarted job lost its capture");
}

function late(gate: owned<Shared<Atomic<boolean>>>, token: owned<Token>): Token {
    while (!gate.value.load()) {}
    return move(token);
}

function detached(): void {
    const gate = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
    const workerGate = copy(gate);
    const released = new Shared<Atomic<int32>>(new Atomic<int32>(0));
    const token = new Token(copy(released));
    spawn<Token>(() => late(move(workerGate), move(token)));
    gate.value.store(true);
    while (released.value.load() === 0) {}
    if (released.value.load() !== 1) throw new Error("late result released twice");
}

function dedicated(): void {
    let input: uint8[] = [1, 2, 3];
    const reader = spawn<uint8[]>(() => reverse(move(input)));
    const result = move(reader).join();
    if (result.count !== 3 || result[0] !== 3 || result[2] !== 1) throw new Error("thread result");
    let outgoing: uint8[] = [4, 5];
    const writer = spawn<void>(() => consume(move(outgoing)));
    move(writer).join();
    const failed = spawn<uint32>(() => fail("failed in thread"));
    try {
        move(failed).join();
    } catch (error) {
        if (error.message !== "failed in thread") throw move(error);
        return;
    }
    throw new Error("thread failed silently");
}

export async function main(): Task<void> {
    unstarted();
    dedicated();
    detached();
    let input: uint8[] = [1, 2, 3];
    const result = await pooled<uint8[]>(() => reverse(move(input)));
    if (result.count !== 3 || result[0] !== 3 || result[2] !== 1) throw new Error("worker result");
    let outgoing: uint8[] = [4, 5];
    await pooled<void>(() => consume(move(outgoing)));
    try {
        await pooled<uint32>(() => fail("failed in worker"));
    } catch (error) {
        if (error.message !== "failed in worker") throw move(error);
        return;
    }
    throw new Error("worker failed silently");
}
