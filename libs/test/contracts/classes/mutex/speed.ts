import { Mutex } from "common:mutex";

export function sample(n: uint32): uint32 {
    const lock = new Mutex<uint32>(0);
    let sum: uint32 = 0;
    for (let i: uint32 = 1; i <= n; i += 1) {
        let guard = lock.lock();
        guard.value += 1;
        sum += guard.value;
    }
    return sum;
}

export function main(): void {
    const observed = sample(32);
    if (observed !== 528) {
        throw new Error("Unexpected result");
    }
}
