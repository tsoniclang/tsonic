import { Map } from "common:collections";
function values<V>(a: Map<int32, V> | null): V[] { return []; }
export function run(a: Map<int32, string>): uint32 { const x: string[] = values(a); return x.len(); }