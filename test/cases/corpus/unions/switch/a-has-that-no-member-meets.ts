function f(x: null | string): int32 { switch (x) { case has<{ a: int32 }>: return 1; default: return 2; } }
export function run(): int32 { return f("a"); }