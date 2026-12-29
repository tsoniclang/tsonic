import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { pooled, spawn } from "common:threads";
import { Send } from "lang:capabilities";
import { once } from "lang:ownership";

type Job = once<() => uint32> & Send;

function run(job: owned<Job>): uint32 {
    return job();
}

function capture(job: owned<Job>): Job {
    return () => run(move(job));
}

function make(calls: owned<Arc<Atomic<uint32>>>): Job {
    return move(() => calls.value.fetchAdd(1));
}

export async function main(): Task<void> {
    const calls = new Arc<Atomic<uint32>>(new Atomic<uint32>(0));
    const a = capture(make(calls.clone()));
    const b = capture(make(calls.clone()));
    const c = capture(make(calls.clone()));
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
