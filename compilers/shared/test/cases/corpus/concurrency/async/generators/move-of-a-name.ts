import { later } from "./turn";
async function* rows(): AsyncSequence<int32> { await later(); yield 1; }
export async function run(): Task<int32> { let sum: int32 = 0; const all = rows(); for await (const n of move(all)) sum += n; return sum; }