import { Mutex } from "common:mutex";
function put(a: mut<int32>, v: int32): void { a = v; }
function inc(n: int32): int32 { return n + 1; }
export function run(n: int32): int32 {
  const m = new Mutex<int32>(n);
  let g = m.lock();
  put(g.value, inc(g.value));
  return g.value;
}