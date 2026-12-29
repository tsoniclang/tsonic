import { Condvar } from "common:mutex";

export function sample(n: uint32): uint32 {
    const cv = new Condvar();
    let sum: uint32 = 0;
    for (let i: uint32 = 1; i <= n; i += 1) {
        cv.notifyOne();
        sum += i;
    }
    return sum;
}

export function main(): void {
    const observed = sample(32);
    if (observed !== 528) {
        throw new Error("Unexpected result");
    }
}
