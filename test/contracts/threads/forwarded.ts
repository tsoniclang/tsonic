import { pooled, spawn } from "common:threads";
import { Sendable } from "lang:capabilities";
import { once } from "lang:ownership";
import { Atomic } from "lang:threads";

type Job = once<() => uint32> & Sendable;

function run(job: owned<Job>): uint32 { return job(); }

function capture(job: owned<Job>): Job {
    return () => run(move(job));
}

function make(calls: owned<Shared<Atomic<uint32>>>): Job {
    return move(() => calls.value.fetchAdd(1));
}

export async function main(): Task<void> {
    const calls = new Shared<Atomic<uint32>>(new Atomic<uint32>(0));
    const a = capture(make(copy(calls)));
    const b = capture(make(copy(calls)));
    const c = capture(make(copy(calls)));
    const first = spawn<uint32>(move(a));
    const second = spawn<uint32>(move(b));
    const third = pooled<uint32>(move(c));
    const x = move(first).join();
    const y = move(second).join();
    const z = await move(third);
    if (calls.value.load() !== 3 || x === y || x === z || y === z || x + y + z !== 3) {
        throw new Error("one-shot job count");
    }
}
