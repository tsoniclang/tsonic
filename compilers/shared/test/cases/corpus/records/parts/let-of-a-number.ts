class Two { a: int32; b: int32; constructor() { this.a = 1; this.b = 2; } }
export function run(): int32 { const t = new Two(); let { a } = t; a += 5; return t.a * 10 + a; }