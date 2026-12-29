import { later } from "./turn";
async function items(): Task<int32[]> { await later(); return [1, 2, 3, 4]; }
export async function run(stop: int32): Task<int32> {
    let n: int32 = 0;
    for (const i of await items()) {
        if (i === 2) continue;
        await later();
        if (i === stop) break;
        n = n * 10 + i;
    }
    return n;
}