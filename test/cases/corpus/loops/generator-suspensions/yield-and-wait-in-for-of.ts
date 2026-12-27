import { later } from "./turn";
async function items(): Task<int32[]> { await later(); return [1, 2, 3, 4]; }
async function* digits(stop: owned<int32>): AsyncSequence<int32> {
    for (const i of await items()) {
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