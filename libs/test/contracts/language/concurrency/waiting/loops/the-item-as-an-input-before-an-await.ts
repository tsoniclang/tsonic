import { byteCount } from "common:text";
async function wait(s: string): Task<uint32> { return s.byteCount(); }
function two(a: string, b: uint32): uint32 { return a.byteCount() + b; }
export async function run(l: owned<string[]>): Task<uint32> { let sum: uint32 = 0; for (const x of l) { const n = two(x, await wait(x)); sum += n; } return sum; }