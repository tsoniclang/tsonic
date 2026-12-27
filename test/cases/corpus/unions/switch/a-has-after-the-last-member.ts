class C { a: int32; constructor() { this.a = 1; } }
function f(x: C | null): int32 { switch (x) { case is<C>: return 1; case null: return 2; case has<{ a: int32 }>: return 3; } }
export function run(): int32 { return f(new C()); }