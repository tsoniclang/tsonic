import { later } from "./turn";
async function read(n: int32): Task<int32> {
    try { if (n === 0) throw new Error("zero"); return n; }
    finally { await later(); }
}
export async function run(n: int32): Task<int32> { try { return await read(n); } catch { return -1; } }