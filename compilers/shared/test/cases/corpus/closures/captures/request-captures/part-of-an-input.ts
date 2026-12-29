function p(n: uint32): uint32 { return n; }
class Big { n: uint32; constructor(n: uint32) { this.n = n; } }
export function run(o: Big): uint32 { const f = (): uint32 => comptime(p(o.n)); return f(); }