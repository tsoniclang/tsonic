class Box { readonly n: int32; constructor() { this.n = 1; } }
export async function run(): Task<Box> { throw new Error("none"); }