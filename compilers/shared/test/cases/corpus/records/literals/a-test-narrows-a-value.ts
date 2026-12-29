type M = { a: int32, k: int32 } | { a: int32, k: string };
export function run(x: int32 | null): void { if (x !== null) { const m: M = { a: x, k: 1 }; } const n: M = { a: x, k: 1 }; }