import { later } from "./turn";
export async function run(flag: boolean): Task<int32> {
    let n: int32 = 0;
    while (true) {
        try { if (flag) { n = 2; break; } n = 5; break; }
        finally { await later(); n = 10 * n + 3; }
    }
    return n;
}