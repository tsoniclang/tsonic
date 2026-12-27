import { later } from "./turn";
async function pause(): Task<void> { await later(); }
async function total(l: owned<int32[][]>, i: uint32): Task<int32> { let sum: int32 = 0; for (const n of l[i]) { await pause(); sum += n; } return sum; }
export async function run(): Task<int32> { return await total([[1], [2, 4]], 1); }