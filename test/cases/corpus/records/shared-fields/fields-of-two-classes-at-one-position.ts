class A { a: int32 | null; constructor() { this.a = 1; } }
class B { b: string | null; constructor() { this.b = "x"; } }
function f(x: A | B): int32 { if (is<A>(x)) { if (x.a === null) return 0; } else if (x.b === null) return 0; if (is<A>(x)) return x.a; return x.b === "x" ? 2 : 3; }
export function run(): int32 { return f(new A()) * 10 + f(new B()); }