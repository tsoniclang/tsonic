import { standard, acquire, descriptor, file, read } from "common:io";

export function sample(n: uint32): uint32 {
    const port = standard(1);
    let sum: uint32 = 0;
    for (let i: uint32 = 1; i <= n; i += 1) {
        const held = acquire(port);
        sum += uint32(descriptor(held)) * i;
    }
    return sum;
}

export function main(): void {
    const observed = sample(32);
    if (observed !== 528) {
        throw new Error("Unexpected result");
    }
}
