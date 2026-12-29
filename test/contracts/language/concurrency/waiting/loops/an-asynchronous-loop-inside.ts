import { byteCount } from "common:text";
async function wait(s: string): Task<uint32> { return s.byteCount(); }
async function* rows(): AsyncSequence<int32> { yield 1; }
export async function run(l: owned<string[]>): Task<uint32> { let sum: uint32 = 0; for (const x of l) { for await (const n of rows()) sum += x.byteCount(); sum += x.byteCount(); } return sum; }