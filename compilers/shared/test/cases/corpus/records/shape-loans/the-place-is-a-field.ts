type U = { v: int32, a: int32 } | { b: int32, v: int32 };
class H { u: U; constructor() { this.u = { b: 1, v: 6 }; } }
export function run(): int32 { const h = new H(); return h.u.v; }