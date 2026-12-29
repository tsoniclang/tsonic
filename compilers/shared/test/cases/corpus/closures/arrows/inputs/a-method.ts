class L { k: int32; constructor() { this.k = 5; } each(call: (n: int32, l: L) => int32): int32 { return call(this.k, this); } }
export function run(): int32 { return new L().each(n => n + 1); }