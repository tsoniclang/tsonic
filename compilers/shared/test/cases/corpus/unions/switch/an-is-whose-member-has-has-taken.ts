class C { a: int32; constructor() { this.a = 1; } }
function f(x: C | null | string): int32 { switch (x) { case has<{ a: int32 }>: return 1; case is<C>: return 0; default: return 2; } }
export function run(): int32 { return f(new C()); }