import { later } from "./turn";
async function below(i: int32): Task<boolean> { await later(); return i < 4; }
async function step(i: int32): Task<int32> { await later(); return i + 1; }
export async function run(stop: int32): Task<int32> {
    let n: int32 = 0;
    rows: for (let i: int32 = 0; await below(i); i = await step(i)) {
        await later();
        for (let j: int32 = 0; j < 2; j = await step(j)) {
            await later();
            if (i === stop) break rows;
            if (j === 1) continue rows;
            n = n * 10 + i + 1;
        }
    }
    return n;
}