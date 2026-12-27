function* items(): Sequence<int32> { yield 3; yield 4; }
async function read(n: int32): Task<int32> { return n; }
export async function run(): Task<int32> {
    let total: int32 = 0;
    for (const n of items()) { const value = await read(n); total += value; }
    return total;
}