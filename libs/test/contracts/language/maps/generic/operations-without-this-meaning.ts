import { Map } from "common:collections";
function fill<T extends Clone>(m: mut<Map<string, T>>, all: mut<T[]>, value: T): void { m.set("a", value.clone()); m.containsKey("a"); m.clear(); all.push(value.clone()); all.remove(0); all.resize(2, value); all.clear(); }
export function run(m: mut<Map<string, int32 | null>>, all: mut<(int32 | null)[]>): void { fill<int32 | null>(m, all, null); }