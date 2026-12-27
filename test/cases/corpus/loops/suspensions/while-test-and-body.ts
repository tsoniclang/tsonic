import { later } from "./turn";
async function below(i: int32): Task<boolean> { await later(); return i < 4; }
export async function run(stop: int32): Task<int32> {
    let n: int32 = 0;
    let i: int32 = 0;
    while (await below(i)) {
        i += 1;
        if (i === 2) continue;
        await later();
        if (i === stop) break;
        n = n * 10 + i;
    }
    return n;
}