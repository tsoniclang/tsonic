class Edit { v: mut<int32, v>; count: int32; constructor(v: mut<int32>) { this.v = v; this.count = 0; } }
type Shape = { edit: Edit; own: int32 };
type Member = string | int32 | Shape;
function plain(m: Member): string | int32 { if (is<Shape>(m)) return 0; return m.clone(); }
export function go(flag: boolean): int32 { let x: int32 = 7; let e: Shape = { edit: new Edit(x), own: 0 }; e.own += 1; const r = flag ? plain(e) : plain(42); return is<int32>(r) ? r : 0; }