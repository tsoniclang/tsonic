type P = { n: int32 };
type Q = P | { n: int32 };
function f<T extends Q>(x: T): int32 { return x.n; }
export function run(): int32 { return f({ n: 4, m: 1 }); }