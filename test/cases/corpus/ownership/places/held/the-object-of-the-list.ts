class Holder { list: mut<int32[]>; constructor(list: mut<int32[]>) { this.list = list; } }
function grow(h: mut<Holder>): uint32 { h.list.clear(); return 1; }
export function run(): int32 { let xs: int32[] = [1, 2]; let o = new Holder(xs); return o.list[grow(o)]; }