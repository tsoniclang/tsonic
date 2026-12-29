@reference class Two { a: int32; constructor() { this.a = 1; } }
export function run(): int32 { const { a } = new Two(); return a; }