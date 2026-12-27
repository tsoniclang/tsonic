class P { n: int32; constructor(n: int32) { this.n = n; } }
class Log { v: borrow<int32, v>; out: Shared<Atomic<int32>>; constructor(v: int32, out: Shared<Atomic<int32>>) { this.v = v; this.out = copy(out); } @drop end(this: mut<Log>): void { this.out.value.store(this.v); } }
function* values(out: owned<Shared<Atomic<int32>>>): Sequence<int32> { const p = new P(8); const g = new Log(p.n, out); yield 1; yield 2; }
export function run(): int32 { const out = new Shared<Atomic<int32>>(new Atomic<int32>(0)); for (const x of values(copy(out))) break; return out.value.load(); }