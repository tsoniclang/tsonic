import type { Print as Show } from "./via.js";
class P implements Show {
  v: int32;
  constructor(v: int32) { this.v = v; }
  render(): int32 { return this.v; }
}
function through(s: Show): int32 { return s.render(); }
export function run(n: int32): int32 {
  let p = new P(n);
  return through(p) + 1;
}