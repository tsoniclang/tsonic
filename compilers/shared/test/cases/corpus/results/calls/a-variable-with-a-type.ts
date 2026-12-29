function f(b: boolean) { if (b) return { a: 1 }; return null; }
export function run(): int32 { const x: { a: int32 } = f(true); return x.a; }