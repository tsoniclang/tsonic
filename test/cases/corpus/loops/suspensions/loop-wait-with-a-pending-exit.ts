import { later } from "./turn";
async function step(i: int32): Task<int32> { await later(); return i + 1; }
export async function run(stop: int32): Task<int32> {
    let n: int32 = 0;
    for (let i: int32 = 0; i < 3; i = await step(i)) {
        try {
            if (i === 0) continue;
            if (i === stop) break;
            n = n * 10 + i + 1;
        } finally { await later(); n = n * 10 + 7; }
    }
    return n;
}