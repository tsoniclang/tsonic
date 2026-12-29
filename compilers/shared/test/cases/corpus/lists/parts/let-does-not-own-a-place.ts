class Box { readonly n: int32; constructor(n: int32) { this.n = n; } }
export function run(): int32 { const p = new Box(1); let [q] = [p]; return q.n; }