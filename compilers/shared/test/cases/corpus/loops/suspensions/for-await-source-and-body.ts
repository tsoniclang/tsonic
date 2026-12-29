import { later } from "./turn";
async function* items(): AsyncSequence<int32> { await later(); yield 1; await later(); yield 2; await later(); yield 3; await later(); yield 4; }
async function source(): Task<AsyncSequence<int32>> { await later(); return items(); }
export async function run(stop: int32): Task<int32> {
    let n: int32 = 0;
    for await (const i of await source()) {
        if (i === 2) continue;
        await later();
        if (i === stop) break;
        n = n * 10 + i;
    }
    return n;
}