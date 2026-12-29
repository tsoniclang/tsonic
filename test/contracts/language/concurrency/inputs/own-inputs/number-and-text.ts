import { byteCount } from "common:text";
import { later } from "./turn";
async function pause(): Task<int32> { await later(); return 1; }
export async function f(n: int32, s: string): Task<int32> { const a = await pause(); return a + n + int32(s.byteCount()); }