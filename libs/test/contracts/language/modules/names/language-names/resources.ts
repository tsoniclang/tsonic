import { Arc, Weak } from "common:arc";
import { Atomic } from "common:atomic";
import { Mutex } from "common:mutex";
export function share(n: int32): Arc<int32> { return new Arc<int32>(n); }
export async function later(n: owned<int32>): Task<int32> { return n; }
export function* count(n: owned<int32>): Sequence<int32> { for (let i = 0; i < n; i += 1) yield i; }
export function lock(m: Mutex<int32>, a: Atomic<int32>, w: Weak<int32>): void {}