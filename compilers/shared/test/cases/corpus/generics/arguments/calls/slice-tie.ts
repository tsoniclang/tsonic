function pick(n: mut<Slice<int32>>): int32 { return 1; }
function pick<T>(n: Slice<T>): int32 { return 2; }
export function main(): void { let xs: int32[] = [1]; const result = pick(xs.slice(0)); }
