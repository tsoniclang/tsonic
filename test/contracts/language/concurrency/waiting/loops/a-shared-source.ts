import { Arc } from "common:arc";
import { later } from "./turn";
async function pause(): Task<void> { await later(); }
async function total(l: owned<Arc<int32[]>>): Task<int32> { let sum: int32 = 0; for (const n of l.value) { await pause(); sum += n; } return sum; }
export async function run(): Task<int32> { return await total(new Arc<int32[]>([3, 4])); }