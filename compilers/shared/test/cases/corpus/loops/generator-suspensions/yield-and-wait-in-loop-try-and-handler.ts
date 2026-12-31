import { later } from "./turn";
async function* digits(stop: owned<int32>): AsyncSequence<int32> {
    let cleaned: int32 = 0;
    for (let i: int32 = 1; i < 4; i += 1) {
        try {
            yield i;
            if (i === stop) throw new Error("stop");
            await later();
        } catch {
            await later();
            yield 8;
            continue;
        } finally {
            cleaned += 1;
        }
    }
    yield cleaned;
}
export async function run(stop: int32): Task<int32> {
    let n: int32 = 0;
    for await (const digit of digits(stop)) n = n * 10 + digit;
    return n;
}