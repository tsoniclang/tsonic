import { blocking } from "./tasks/blocking";

function reverse(bytes: owned<uint8[]>): uint8[] {
    let output: uint8[] = [];
    for (let i = bytes.count; i > 0; i -= 1) output.add(bytes[i - 1]);
    return move(output);
}

function fail(message: owned<string>): uint32 {
    throw new Error(message);
}

function consume(bytes: owned<uint8[]>): void {
    if (bytes.count !== 2) throw new Error("empty work");
}

export async function main(): Task<void> {
    let input: uint8[] = [1, 2, 3];
    const result = await blocking(move(input), reverse);
    if (result.count !== 3 || result[0] !== 3 || result[2] !== 1) throw new Error("worker result");
    let outgoing: uint8[] = [4, 5];
    await blocking(move(outgoing), consume);
    try {
        await blocking("failed in worker", fail);
    } catch (error) {
        if (error.message !== "failed in worker") throw move(error);
        return;
    }
    throw new Error("worker failed silently");
}
