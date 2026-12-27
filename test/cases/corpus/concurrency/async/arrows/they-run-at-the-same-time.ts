import { later } from "./turn";
async function pause(): Task<int32> { await later(); return 1; }
export async function run(): Task<int32> { const n: int32 = 4; const f = move(async (more: int32): Task<int32> => { const own = n + more; return own + await pause(); }); const a = f(1); const b = f(2); return await move(a) + await move(b); }