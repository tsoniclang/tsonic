import { Map } from "common:collections";

export function sample(n: uint32): uint32 {
    let map = new Map<uint32, uint32>();
    let sum: uint32 = 0;
    for (let i: uint32 = 1; i <= n; i += 1) {
        map.set(i, i);
        sum += map[i];
    }
    return sum;
}

export function main(): void {
    const observed = sample(32);
    if (observed !== 528) {
        throw new Error("Unexpected result");
    }
}
