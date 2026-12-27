class Two { a: borrow<string, a>; constructor(a: string) { this.a = a; } }
export function run(s: string): int32 { const { a } = new Two(s); return 1; }