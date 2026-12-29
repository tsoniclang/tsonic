@reference class Node { n: int32; constructor() { this.n = 1; } constructor(n: int32) { this.n = n; } }
export function run(): int32 { return new Node().n + new Node(5).n; }