function both(a: mut<int32>, b: mut<int32>): void { a += b; }
export function run(i: uint32, j: uint32): void { let xs: int32[2] = [2, 3]; both(xs[i], xs[j]); }