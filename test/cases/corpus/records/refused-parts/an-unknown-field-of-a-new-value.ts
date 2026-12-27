class Two { a: int32; constructor() { this.a = 1; } get(): int32 { return 1; } }
export function run(): int32 { const { b, get } = new Two(); return b; }