class C { a: int32; constructor() { this.a = 1; } }
function f(x: C | null): int32 { switch (x) { case null: return 0; case has<{ a: int32 }>: return x.a; } }
export function run(): int32 { return f(new C()); }