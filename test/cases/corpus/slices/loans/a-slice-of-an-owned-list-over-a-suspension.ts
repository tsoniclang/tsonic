import { later } from "./turn";
async function wait(): Task<void> { await later(); }
async function first(items: owned<int32[]>): Task<int32> { const part = items.slice(0); await wait(); return part[0]; }
export async function run(): Task<int32> { return await first([9, 8]); }