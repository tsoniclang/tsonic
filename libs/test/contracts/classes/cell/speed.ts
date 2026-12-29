import { Cell } from "common:cell";

export function sample(n: uint32): uint32 {
    const c = new Cell<uint32>(0);
    let sum: uint32 = 0;
    for (let i: uint32 = 1; i <= n; i += 1) {
        c.set(i);
        sum += c.get();
    }
    return sum;
}

export function main(): void {
    const observed = sample(32);
    if (observed !== 528) {
        throw new Error("Unexpected result");
    }
}
