import { Map } from "common:collections";
function pick(a: owned<Map<int32, int32>>, b: owned<Map<int32, int32>>, first: boolean): Map<int32, int32> { if (first) return move(a); return move(b); }
export function run(n: int32): int32 { let m = new Map<int32, int32>(); m.set(1, n); return pick(move(m), new Map<int32, int32>(), true).get(1) ?? 0; }