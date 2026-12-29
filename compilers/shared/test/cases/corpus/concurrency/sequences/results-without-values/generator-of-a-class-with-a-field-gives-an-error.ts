class Box { readonly n: int32; constructor() { this.n = 1; } }
export function* run(): Sequence<Box> { throw new Error("none"); }