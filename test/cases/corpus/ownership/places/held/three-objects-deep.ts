class Holder { list: mut<int32[]>; constructor(list: mut<int32[]>) { this.list = list; } }
class Outer { inner: Holder; n: int32; constructor(xs: mut<int32[]>) { this.inner = new Holder(xs); this.n = 0; } }
class Third { outer: Outer; constructor(xs: mut<int32[]>) { this.outer = new Outer(xs); } }
function grow(h: mut<Holder>): uint32 { h.list.clear(); return 1; }
export function run(): int32 { let xs: int32[] = [1, 2]; let t = new Third(xs); return t.outer.inner.list[grow(t.outer.inner)]; }