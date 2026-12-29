import { byteCount } from "common:text";
import { later } from "./turn";
async function pause(): Task<void> { await later(); }
async function total(l: owned<string[]>): Task<uint32> { let sum: uint32 = 0; for (const s of l.slice(1)) { await pause(); sum += s.byteCount(); } return sum; }
export async function run(): Task<uint32> { return await total(["skip", "one", "ab"]); }