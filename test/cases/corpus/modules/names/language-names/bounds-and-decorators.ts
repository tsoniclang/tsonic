@reference class Node { n: int32; constructor() { this.n = 0; } }
function both<T extends Clone & Send>(value: T): T { return value.clone(); }
export function run(n: int32): int32 { return both(n) + new Node().n; }