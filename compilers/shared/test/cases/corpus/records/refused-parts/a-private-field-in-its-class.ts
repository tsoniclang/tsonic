class Two { private a: int32; constructor() { this.a = 1; } get(): int32 { const { a } = this; return a; } }
export function run(p: Two): int32 { return p.get(); }