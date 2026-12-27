class Box { readonly n: int32; constructor(n: int32) { this.n = n; } }
function first<N extends comptime<uint32>>(xs: owned<Box[N]>): int32 { const [a, , ] = move(xs); return a.n; }
export function run(): int32 { return first<1>([new Box(3)]); }