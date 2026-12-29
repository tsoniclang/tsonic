import { Arc } from "common:arc";
import { Map } from "common:collections";
function same(m: owned<Map<int32, () => int32>>): Map<int32, () => int32> { return move(m); }
export function run(): Map<int32, () => int32> { const n = new Arc<int32>(1); let m = new Map<int32, () => int32>(); m.set(1, () => n.value); return same(move(m)); }