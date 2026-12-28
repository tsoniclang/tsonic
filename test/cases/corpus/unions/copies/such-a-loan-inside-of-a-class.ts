class View implements Copyable { v: borrow<int32[], v>; count: int32; constructor(v: int32[]) { this.v = v; this.count = 0; } }
class Outer implements Copyable { view: View; own: int32; constructor(view: owned<View>) { this.view = move(view); this.own = 0; } }
type Member = string | int32 | Outer;
function check(m: Member): int32 { if (is<string>(m)) return -1; let c = copy(m); if (is<int32>(c)) return c; c.view.count += 1; c.own += 2; return c.view.count + c.own; }
export function go(flag: boolean): int32 { let values: int32[] = []; values.push(7); let v = new Outer(new View(values)); const r = flag ? check(v) : check(42); return (v.view.count + v.own) * 100 + r; }