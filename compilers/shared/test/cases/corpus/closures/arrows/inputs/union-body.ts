class P { n: int32; constructor() { this.n = 3; } }
type F = ((a: int32) => int32) | ((a: P, b: int32) => int32);
export function run(): int32 { const f: F = a => a.n; return 1; }