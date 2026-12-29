function both(f: mut<() => void>, x: int32): void { f(); }
export function run(): int32 { let n: int32 = 1; both(() => { n = 2; }, n + 0); return n; }