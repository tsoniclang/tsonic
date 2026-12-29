type U = { n: int32, a: int32 } | { n: int32, b: string };
export function run(x: mut<U>): void { x.n = 2; }