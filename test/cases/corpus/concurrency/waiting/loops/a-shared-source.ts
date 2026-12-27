import { later } from "./turn";
async function pause(): Task<void> { await later(); }
async function total(l: owned<Shared<int32[]>>): Task<int32> { let sum: int32 = 0; for (const n of l.value) { await pause(); sum += n; } return sum; }
export async function run(): Task<int32> { return await total(new Shared<int32[]>([3, 4])); }