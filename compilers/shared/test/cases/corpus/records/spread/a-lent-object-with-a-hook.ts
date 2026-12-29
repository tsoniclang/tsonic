class H { n: int32; constructor() { this.n = 1; } @drop end(this: mut<H>): void {} }
export function run(): int32 { const h = new H(); const q = { ...h, m: 2 }; return q.n * 10 + q.m; }