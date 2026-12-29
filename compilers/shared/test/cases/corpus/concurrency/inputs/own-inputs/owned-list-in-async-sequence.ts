import { later } from "./turn";
async function* sizes<T>(xs: owned<T[]>, extra: owned<T>): AsyncSequence<uint32> {
    let held = move(xs);
    yield held.len();
    await later();
    held.push(move(extra));
    yield held.len();
}
export async function run(): Task<uint32> {
    let n: uint32 = 0;
    for await (const size of sizes<int32>([5], 6)) n = n * 10 + size;
    return n;
}
