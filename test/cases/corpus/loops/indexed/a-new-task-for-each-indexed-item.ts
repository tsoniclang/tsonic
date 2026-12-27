import { later } from "./turn";
async function total(items: owned<int32[]>): Task<int32> { const seen: borrow<Indexed<int32>> = items; let sum: int32 = 0; for (const item of seen) { await later(); sum += item; } return sum; }
export async function run(): Task<int32> { return await total([2, 7]); }