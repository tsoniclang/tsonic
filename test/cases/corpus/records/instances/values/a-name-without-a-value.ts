class Part { readonly n: int32; constructor(n: int32) { this.n = n; } }
function make(n: int32): Part { throw new Error("never"); }
export function run(): int32 { let z: Part; return 1; }