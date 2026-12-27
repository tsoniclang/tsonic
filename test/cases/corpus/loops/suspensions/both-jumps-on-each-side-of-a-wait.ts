import { later } from "./turn";
async function below(i: int32): Task<boolean> { await later(); return i < 4; }
async function step(i: int32): Task<int32> { await later(); return i + 1; }
export async function run(before: boolean, stop: int32): Task<int32> {
    let n: int32 = 0;
    for (let i: int32 = 0; await below(i); i = await step(i)) {
        if (i === 1 && before) continue;
        if (i === stop && before) break;
        n = n * 10 + 8;
        await later();
        if (i === 1) continue;
        if (i === stop) break;
        n = n * 10 + i + 1;
    }
    return n;
}