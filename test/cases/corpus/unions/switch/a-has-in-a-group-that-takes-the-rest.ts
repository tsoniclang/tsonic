class C { a: int32; constructor() { this.a = 1; } }
function f(x: C | null | string): int32 { switch (x) { case is<string>: return 0; case null: case has<{ a: int32 }>: return x === null ? 1 : x.a + 1; } }
export function run(): int32 { return f(new C()) * 10 + f(null); }