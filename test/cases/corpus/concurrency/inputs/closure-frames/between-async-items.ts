import { later } from "./turn";
async function* items(n: owned<int32>): AsyncSequence<int32> {
    const g = move((): int32 => n);
    yield 2;
    await later();
    yield g();
}
export async function run(n: int32): Task<int32> {
    let sum: int32 = 0;
    for await (const item of items(n)) sum += item;
    return sum;
}