import { Arc } from "common:arc";
async function pause(): Task<int32> { return 1; }
export async function run(): Task<int32> { const all = new Arc<int32>(4); const f = move(async (): Task<int32> => { const own = all.clone(); await pause(); return own.value; }); return await f() + await f(); }