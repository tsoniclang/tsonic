import { later as waitAgain } from "./turn";
async function pause(): Task<int32> { await waitAgain(); return 1; }
async function later(f: owned<() => int32>): Task<int32> { const n = await pause(); return f() + n; }
export function run(n: int32): Task<int32> { const own = n; return later(move((): int32 => own)); }