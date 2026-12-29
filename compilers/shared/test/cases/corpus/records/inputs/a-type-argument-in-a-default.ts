function make<T>(x: int32): int32 { return x; }
function f({ a = make<string>(6) }: { a: int32 | null }): int32 { return a; }
export function run(): int32 { const g = ({ a = make<string>(7) }: { a: int32 | null }) => a; return f({ a: null }) * 10 + g({ a: null }); }