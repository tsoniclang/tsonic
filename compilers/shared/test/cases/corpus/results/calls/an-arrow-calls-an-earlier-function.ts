function earlier(x: int32) { return x + 1; }
export function run(): int32 { const f = (x: int32) => earlier(x); return f(1); }