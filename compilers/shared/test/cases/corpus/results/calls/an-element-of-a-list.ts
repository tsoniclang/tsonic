function f(b: boolean) { if (b) return "str"; return 2; }
export function run(): int32 { const x: int32[] = [f(true)]; return x[0]; }