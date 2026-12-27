import { later } from "./turn";
async function below(i: int32): Task<boolean> { await later(); return i < 4; }
async function* digits(stop: owned<int32>): AsyncSequence<int32> {
    let i: int32 = 0;
    do {
        const digit = i + 1;
        i += 1;
        if (digit === 2) continue;
        await later();
        yield digit;
        if (digit === stop) break;
        await later();
    } while (await below(i));
}
export async function run(stop: int32): Task<int32> {
    let n: int32 = 0;
    for await (const digit of digits(stop)) n = n * 10 + digit;
    return n;
}