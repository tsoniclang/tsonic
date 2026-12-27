import { later } from "./turn";
async function pause(): Task<void> { await later(); }
async function total(a: owned<int32[]>, b: owned<int32[]>, c: owned<boolean>): Task<int32> { let sum: int32 = 0; for (const n of c ? a : b) { await pause(); sum += n; } return sum; }
export async function run(): Task<int32> { const a = await total([2, 3], [9], true); const b = await total([6], [3, 4], false); return a * 10 + b; }