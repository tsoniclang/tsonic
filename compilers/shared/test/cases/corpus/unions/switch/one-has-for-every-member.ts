class C { a: int32; constructor() { this.a = 4; } }
function f(x: C | { a: int32 }): int32 { switch (x) { case has<{ a: int32 }>: return x.a; } }
export function run(): int32 { return f(new C()); }