class A { n: int32; constructor(n: int32) { if (n < 0) throw new Error("below"); this.n = n; } constructor(s: string) { this.n = 4; } }
function tried(n: int32): int32 { try { return new A(n).n; } catch (error) { return -1; } }
export function run(): int32 { return tried(-3) + new A("").n; }