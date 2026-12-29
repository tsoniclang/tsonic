type O = { n: int32; tx: int32 | null };
function reset(o: mut<O>): void { o.tx = null; }
export function run(o: mut<O>): int32 { if (o.tx === null) return 0; reset(o); return o.tx; }