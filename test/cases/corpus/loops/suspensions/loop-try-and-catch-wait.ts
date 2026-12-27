import { later } from "./turn";
async function step(i: int32): Task<int32> { await later(); return i + 1; }
export async function run(fail: int32): Task<int32> {
    let n: int32 = 0;
    for (let i: int32 = 0; i < 3; i = await step(i)) {
        try {
            await later();
            if (i === fail) throw new Error("stop");
            n = n * 10 + i + 1;
        } catch { await later(); n = n * 10 + 8; continue; }
        finally { n = n * 10 + 7; }
    }
    return n;
}