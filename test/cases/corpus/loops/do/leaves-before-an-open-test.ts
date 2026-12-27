function f(a: boolean): int32 { do { return 1; } while (a); }
export function run(): int32 { return f(true); }