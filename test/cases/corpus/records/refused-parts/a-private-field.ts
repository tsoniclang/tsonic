class Two { private a: int32; constructor() { this.a = 1; } }
export function run(p: Two): int32 { const { a } = p; return a; }