class Plain { n: int32; constructor(n: int32) { this.n = n; } }
class Other { n: int32; constructor(n: int32) { this.n = n; } }
class Third { n: int32; constructor(n: int32) { this.n = n; } }
type Few = Plain | Other;
type Many = Plain | Other | Third;
function value(x: Many): int32 { if (is<Plain>(x)) return x.n; if (is<Other>(x)) return x.n * 10; return -1; }
export function f(first: boolean): int32 { const few: Few = first ? new Plain(3) : new Other(4); if (is<Plain>(few)) { const wide: Many = move(few); return value(wide); } const wide: Many = move(few); return value(wide); }