function set(a: mut<int32>, b: int32): void { a = b; }
function clearAndCount(xs: mut<int32[]>): int32 { xs.clear(); return 0; }
export function run(): void { let xs: int32[] = [1]; set(xs[0], clearAndCount(xs)); }