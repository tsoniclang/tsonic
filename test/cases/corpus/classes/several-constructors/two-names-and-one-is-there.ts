class N { n: int32; constructor(n: int32) { this.n = n; } }
class Crop { image: borrow<N, a | b>; constructor(a: N, b: N, first: boolean) { this.image = first ? a : b; } constructor(a: N, c: N) { this.image = a; } }
export function run(): int32 { const x = new N(1); const y = new N(2); return new Crop(x, y, false).image.n * 10 + new Crop(x, y).image.n; }