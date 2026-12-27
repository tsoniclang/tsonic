import { later } from "./turn";
async function pause(): Task<void> { await later(); }
export async function run(rows: owned<int32[][]>, index: uint32): Task<int32> { let total: int32 = 0; const row = replace(rows[index], []); for (const value of row) { await pause(); total += value; } return total; }