@reference class Two { a: int32; constructor(a: int32) { this.a = a; } }
export function run(): int32 { const t = new Two(4); const { a } = t; return a; }