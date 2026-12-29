import { replace } from "common:ownership";

export function sample(n: uint32): uint32 {
    let a: uint32 = 0;
    let sum: uint32 = 0;
    for (let i: uint32 = 1; i <= n; i += 1) {
        sum += replace(a, i);
    }
    return sum + a;
}

export function main(): void {
    const observed = sample(32);
    if (observed !== 528) {
        throw new Error("Unexpected result");
    }
}
