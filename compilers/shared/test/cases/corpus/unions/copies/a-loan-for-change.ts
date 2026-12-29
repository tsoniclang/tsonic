class Edit { v: mut<int32, v>; count: int32; constructor(v: mut<int32>) { this.v = v; this.count = 0; } }
type Member = string | int32 | Edit;
function plain(m: Member): string | int32 { if (is<Edit>(m)) return 0; return m.clone(); }
export function go(flag: boolean): int32 { let x: int32 = 7; let e = new Edit(x); e.count += 1; const r = flag ? plain(e) : plain(42); return is<int32>(r) ? r : 0; }