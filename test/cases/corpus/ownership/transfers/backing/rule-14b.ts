type P = { a: int32; b: int32 };
function both(a: mut<int32>, b: mut<int32>): void { a += b; }
export function run(): void { let p: P = { a: 2, b: 3 }; both(p.a, p.a); }