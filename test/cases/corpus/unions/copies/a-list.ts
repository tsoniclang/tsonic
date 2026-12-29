class Many { ids: int32[]; constructor() { this.ids = []; } }
type Member = string | int32 | Many;
function plain(m: Member): string | int32 { if (is<Many>(m)) return 0; return m.clone(); }
export function go(flag: boolean): int32 { let many = new Many(); many.ids.push(1); const r = flag ? plain(many) : plain(42); return is<int32>(r) ? r : 0; }