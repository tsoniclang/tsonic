class View implements Copyable { v: borrow<int32[], v>; count: int32; constructor(v: int32[]) { this.v = v; this.count = 0; } }
type Member = string | int32 | View;
function check(m: Member): int32 { if (is<string>(m)) return -1; let c = copy(m); if (is<int32>(c)) return c; c.count += 1; return c.count; }
export function go(flag: boolean): int32 { let values: int32[] = []; values.push(7); let v = new View(values); const r = flag ? check(v) : check(42); return v.count * 100 + r; }