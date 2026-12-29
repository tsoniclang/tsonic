import { later } from "./turn";
async function pause(): Task<int32> { await later(); return 1; }
export function run(): Task<int32> { const n: int32 = 4; const f = async (): Task<int32> => { const own = n; return own + await pause(); }; return f(); }