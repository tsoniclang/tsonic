function make(x: int32 | null): { a: int32 | null, b: int32 } { return { a: x, b: 3 }; }
export function run(x: int32 | null): int32 { const { b, a = b + 4 } = make(x); return a * 10 + b; }