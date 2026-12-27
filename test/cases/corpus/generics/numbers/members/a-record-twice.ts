type P = { n: int32 };
function f<T extends P | P>(x: T): int32 { return x.n; }
export function run(): int32 { return f({ n: 4 }); }