class N { n: int32; constructor(n: int32) { this.n = n; } }
class Crop { image: borrow<N, source>; constructor(only: N) { this.image = only; } constructor(mask: N, source: N) { this.image = source; } }
export function run(): int32 { const a = new N(1); const b = new N(2); return new Crop(a, b).image.n * 10 + new Crop(a).image.n; }