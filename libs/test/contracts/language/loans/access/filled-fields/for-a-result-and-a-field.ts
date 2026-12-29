import { Map } from "common:collections";
function keep<T>(items: owned<Map<int32, T>>): origins<Map<int32, T>, items> { return move(items); }
class Table<T> { m: origins<Map<int32, T>, m | k>; constructor(m: owned<Map<int32, T>>, k: owned<T>) { this.m = move(m); this.m.set(1, move(k)); } }
export function run(n: int32): int32 { const a = new Table<() => int32>(keep(new Map<int32, () => int32>()), () => n); const b = new Table<int32>(keep(new Map<int32, int32>()), n); return int32(a.m.len()) + (b.m.get(1) ?? 0); }