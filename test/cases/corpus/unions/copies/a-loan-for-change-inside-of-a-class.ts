class Edit { v: mut<int32, v>; count: int32; constructor(v: mut<int32>) { this.v = v; this.count = 0; } }
class Outer { edit: Edit; own: int32; constructor(edit: owned<Edit>) { this.edit = move(edit); this.own = 0; } }
type Member = string | int32 | Outer;
function plain(m: Member): string | int32 { if (is<Outer>(m)) return 0; return m.clone(); }
export function go(flag: boolean): int32 { let x: int32 = 7; let e = new Outer(new Edit(x)); e.own += 1; const r = flag ? plain(e) : plain(42); return is<int32>(r) ? r : 0; }