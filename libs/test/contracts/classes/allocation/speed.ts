import { Allocation } from "common:allocation";
import { unsafe } from "lang:unsafe";

export function sample(n: uint32): uint32 {
    let sum: uint32 = 0;
    for (let i: uint32 = 1; i <= n; i += 1) {
        const a = unsafe(() => new Allocation<uint32, uint32>(0, i));
        sum += unsafe(() => a.take());
        unsafe(() => a.release());
    }
    return sum;
}

export function main(): void {
    const observed = sample(32);
    if (observed !== 528) {
        throw new Error("Unexpected result");
    }
}
