import { byteCount } from "common:text";
async function wait(s: string): Task<uint32> { return s.byteCount(); }
class A { n: int32; constructor(n: int32) { this.n = n; } }
export async function run(l: A[]): Task<int32> { let n: int32 = 0; const own: borrow<A[]> = l; for (const a of own) { const k = await wait(""); n += a.n; } return n; }