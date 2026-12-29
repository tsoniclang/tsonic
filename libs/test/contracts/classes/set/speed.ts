import { Set } from "common:collections";

export function sample(n: uint32): uint32 {
    let seen = new Set<uint32>();
    let sum: uint32 = 0;
    for (let i: uint32 = 1; i <= n; i += 1) {
        seen.insert(i);
        if (seen.contains(i)) {
            sum += i;
        }
    }
    return sum;
}

export function main(): void {
    const observed = sample(32);
    if (observed !== 528) {
        throw new Error("Unexpected result");
    }
}
