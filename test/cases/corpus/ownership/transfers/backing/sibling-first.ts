class Holder { n: int32; f: () => int32; constructor() { this.n = 1; this.f = (): int32 => 0; } }
export function run(): void { let o = new Holder(); o.f = (): int32 => o.n + o.f(); }