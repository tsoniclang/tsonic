import { scope, spawn, pooled } from "common:threads";

export function sample(n: uint32): uint32 {
    let sum: uint32 = 0;
    for (let i: uint32 = 1; i <= n; i += 1) {
        const input = i;
        const job = spawn<uint32>(move((): uint32 => input));
        sum += move(job).join();
    }
    return sum;
}

export function main(): void {
    const observed = sample(32);
    if (observed !== 528) {
        throw new Error("Unexpected result");
    }
}
