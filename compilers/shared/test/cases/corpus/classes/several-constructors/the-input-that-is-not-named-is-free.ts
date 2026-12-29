class N { n: int32; constructor(n: int32) { this.n = n; } }
class Crop { image: borrow<N, source>; constructor(source: N, mask: N) { this.image = source; } constructor(only: N) { this.image = only; } }
export function run(): int32 { const a = new N(1); let b = new N(2); const one = new Crop(a, b); b.n = 5; return one.image.n; }