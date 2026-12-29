class Two { a: int32; b: int32; constructor() { this.a = 1; this.b = 2; } sum(): int32 { const { a, b } = this; return a * 10 + b; } }
export function run(): int32 { return new Two().sum(); }