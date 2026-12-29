function make(): () => int32 { return () => 1; }
export function run(): int32 { let s: int32 = 0; for (const [a, b] of [[make(), make()], [make(), make()]]) s += a() + b(); return s; }