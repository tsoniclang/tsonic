import { later } from "./turn";
async function step(i: int32): Task<int32> { await later(); return i + 1; }
export async function run(skip: int32): Task<int32> {
    let result: int32 = 0;
    for (let i: int32 = 0; i < 4; i = await step(i)) {
        if (i === skip) continue;
        result = result * 10 + i + 1;
    }
    return result;
}