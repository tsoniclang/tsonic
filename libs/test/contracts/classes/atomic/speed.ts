import { Atomic, Acquire, Release, Relaxed, AcqRel, SeqCst, fence } from "common:atomic";

export function sample(n: uint32): uint32 {
    const v = new Atomic<uint32>(1);
    let sum: uint32 = 0;
    for (let i: uint32 = 1; i <= n; i += 1) {
        sum += v.fetchAdd(1, SeqCst);
    }
    return sum;
}

export function main(): void {
    const observed = sample(32);
    if (observed !== 528) {
        throw new Error("Unexpected result");
    }
}
