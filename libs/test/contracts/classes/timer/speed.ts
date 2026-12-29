import { TimerHandle, timeoutWait } from "common:timers";

export async function sample(n: uint32): Task<uint32> {
    let sum: uint32 = 0;
    for (let i: uint32 = 1; i <= n; i += 1) {
        await timeoutWait(1, true);
        sum += i;
    }
    return sum;
}

export async function main(): Task<void> {
    const observed = await sample(32);
    if (observed !== 528) {
        throw new Error("Unexpected result");
    }
}
