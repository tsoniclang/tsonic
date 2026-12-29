import { Map } from "common:collections";
export function run(a: owned<Map<string, int32>>): uint32 { const b = a; return b.len(); }