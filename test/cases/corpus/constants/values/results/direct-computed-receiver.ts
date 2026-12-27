class P implements ImplicitlyCopyable { x: int32; constructor(n: int32) { this.x = n; } n(): int32 { return this.x; } }
export function run(): int32 { return comptime(new P(3)).n(); }