type U = { n: int32 } | { n: int64 };
export function run(x: U): void { const y = x.n; }