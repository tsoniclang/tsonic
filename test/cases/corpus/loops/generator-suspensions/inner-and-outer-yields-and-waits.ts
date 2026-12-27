import { later } from "./turn";
async function step(i: int32): Task<int32> { await later(); return i + 1; }
async function* digits(stop: owned<int32>): AsyncSequence<int32> {
    rows: for (let i: int32 = 0; i < 3; i = await step(i)) {
        await later();
        yield i + 1;
        for (let j: int32 = 0; j < 2; j = await step(j)) {
            if (i === stop) break rows;
            yield 7;
            await later();
            continue rows;
        }
    }
}
export async function run(stop: int32): Task<int32> {
    let n: int32 = 0;
    for await (const digit of digits(stop)) n = n * 10 + digit;
    return n;
}