import { channel, sendAsync, receiveAsync } from "common:threads";

export async function sample(n: uint32): Task<uint32> {
    const pair = channel<uint32>(1);
    let sum: uint32 = 0;
    for (let i: uint32 = 1; i <= n; i += 1) {
        await sendAsync(pair.sender, i);
        const item = await receiveAsync(pair.receiver);
        if (item === null) {
            throw new Error("Closed");
        }
        sum += item.value;
    }
    return sum;
}

export async function main(): Task<void> {
    const observed = await sample(32);
    if (observed !== 528) {
        throw new Error("Unexpected result");
    }
}
