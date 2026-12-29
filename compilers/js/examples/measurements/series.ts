import { Sequence } from "lang:sequences";
export function* range(limit: owned<uint32>): Sequence<uint32> {
    for (let index: uint32 = 0; index < limit; index += 1) {
        yield index;
    }
}

async function sample(value: owned<int32>): Task<int32> {
    return value;
}

export async function offset(value: owned<int32>, delta: owned<int32>): Task<int32> {
    const initial = await sample(value);
    return initial + delta;
}
