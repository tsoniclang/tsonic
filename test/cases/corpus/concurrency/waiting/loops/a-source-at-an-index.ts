import { later } from "./turn";
async function pause(): Task<void> { await later(); }
async function total(rows: owned<int32[][]>, index: uint32): Task<int32> { let total: int32 = 0; for (const value of rows[index]) { await pause(); total += value; } return total; }
export async function run(): Task<int32> { return await total([[2], [3, 4]], 1); }