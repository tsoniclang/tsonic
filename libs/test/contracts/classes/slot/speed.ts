import { slot, process, thread, executor } from "common:threads";

export function sample(n: uint32): uint32 {
    let sum: uint32 = 0;
    for (let i: uint32 = 1; i <= n; i += 1) {
        const item = slot<uint32>(thread, (): uint32 => 1);
        sum += item.value * i;
    }
    return sum;
}

export function main(): void {
    const observed = sample(32);
    if (observed !== 528) {
        throw new Error("Unexpected result");
    }
}
