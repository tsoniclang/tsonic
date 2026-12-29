class H { n: int32; constructor(n: int32) { this.n = n; } }
export function make(n: int32): H { return new H(n); }
export function run(x: int32): int32 { return make(x).n; }