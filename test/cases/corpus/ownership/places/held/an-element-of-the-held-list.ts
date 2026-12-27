class Holder { list: mut<int32[]>; constructor(list: mut<int32[]>) { this.list = list; } }
class Outer { inner: Holder; n: int32; constructor(xs: mut<int32[]>) { this.inner = new Holder(xs); this.n = 0; } }
function step(n: mut<int32>): uint32 { n += 4; return 1; }
export function run(): int32 { let xs: int32[] = [1, 2]; let o = new Outer(xs); return o.inner.list[step(o.inner.list[1])]; }