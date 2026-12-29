function f(b: boolean): int32 | string { if (b) return "str"; return 2; }
export function run(): int32 { return f(false); }