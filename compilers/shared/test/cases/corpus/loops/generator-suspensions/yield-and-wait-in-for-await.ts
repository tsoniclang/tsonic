import { later } from "./turn";
async function* items(): AsyncSequence<int32> { await later(); yield 1; await later(); yield 2; await later(); yield 3; await later(); yield 4; }
async function source(): Task<AsyncSequence<int32>> { await later(); return items(); }
async function* digits(stop: owned<int32>): AsyncSequence<int32> {
    for await (const i of await source()) {
        yield i;
        if (i === stop) break;
        await later();
        if (i === 2) continue;
        yield 7;
    }
}
export async function run(stop: int32): Task<int32> {
    let n: int32 = 0;
    for await (const digit of digits(stop)) n = n * 10 + digit;
    return n;
}