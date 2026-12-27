import { later } from "./turn";
async function pause(): Task<void> { await later(); }
async function total(l: owned<int32[][]>): Task<int32> { let sum: int32 = 0; const row: borrow<int32[]> = l[0]; for (const n of row) { await pause(); sum += n; } return sum; }
export async function run(): Task<int32> { return await total([[2, 3]]); }