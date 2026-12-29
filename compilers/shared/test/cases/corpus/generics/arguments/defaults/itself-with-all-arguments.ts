class Good<T = Good<int32>> { n: int32; constructor(n: int32) { this.n = n; } }
export function run(): int32 { const h: Good<Good<int32>> = new Good(1); return h.n; }