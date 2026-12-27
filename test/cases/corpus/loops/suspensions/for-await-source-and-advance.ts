import { later } from "./turn";
async function* items(): AsyncSequence<int32> { await later(); yield 1; await later(); yield 2; await later(); yield 3; await later(); yield 4; }
async function source(): Task<AsyncSequence<int32>> { await later(); return items(); }
export async function run(): Task<int32> {
    let n: int32 = 0;
    for await (const i of await source()) n = n * 10 + i;
    return n;
}