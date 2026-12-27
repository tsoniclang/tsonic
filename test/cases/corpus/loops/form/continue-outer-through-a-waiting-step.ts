import { later } from "./turn";
async function step(i: int32): Task<int32> { await later(); return i + 1; }
export async function run(): Task<int32> {
    let result: int32 = 0;
    rows: for (let i: int32 = 0; i < 3; i = await step(i)) {
        for (let j: int32 = 0; j < 3; j += 1) {
            if (j === i) continue rows;
            result = result * 10 + i + j;
        }
    }
    return result;
}