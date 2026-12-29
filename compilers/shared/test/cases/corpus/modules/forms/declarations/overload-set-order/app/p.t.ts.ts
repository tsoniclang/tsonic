export function f(a: int32): int32 { return a + 1; }
export function f(a: string): string { return a; }
export function run(): int32 { return f("abc") === "abc" ? f(3) : 0; }