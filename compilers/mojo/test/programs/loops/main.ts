import { AsyncSequence } from "lang:sequences";
import { sleep, twice } from "./later.js";

async function* parts(count: owned<int32>): AsyncSequence<int32> {
    for (let i: int32 = 0; i < count; i += 1) {
        await sleep(1);
        yield await twice(i);
    }
}

export async function sum(count: int32): Task<int32> {
    let result: int32 = 0;
    for await (const part of parts(count)) {
        result += part;
    }
    return result;
}

export async function wrong(names: string[]): Task<string> {
    return names[1];
}
