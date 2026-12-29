import { Map } from "common:collections";
function same(m: owned<Map<int32, () => int32>>): Map<int32, () => int32> { return move(m); }
export function run(n: int32): int32 { let m = new Map<int32, () => int32>(); m.set(1, () => 5); return same(move(m)).len() === 1 ? n : 0; }