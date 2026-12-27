function log(x: int32): void { }
export function run(): int32 { const f = (x: int32) => { if (x > 1) return x; return log(x); }; f(3); return 1; }