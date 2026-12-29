import { later } from "./turn";
async function step(i: int32): Task<int32> { await later(); return i + 1; }
export async function run(stop: int32): Task<int32> {
    let result: int32 = 0;
    for (let i: int32 = 0; i < 4; i = await step(i)) {
        await later();
        if (i === stop) break;
        result = result * 10 + i + 1;
        continue;
    }
    return result;
}