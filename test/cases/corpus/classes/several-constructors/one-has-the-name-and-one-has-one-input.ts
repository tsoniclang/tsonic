class N { n: int32; constructor(n: int32) { this.n = n; } }
class Crop { image: borrow<N, source>; constructor(source: N, mask: N) { this.image = source; } constructor(only: N) { this.image = only; } }
export function run(): int32 { const a = new N(1); const b = new N(2); const one = new Crop(a, b); const two = new Crop(b); return one.image.n * 10 + two.image.n; }