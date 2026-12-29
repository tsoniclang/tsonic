class Box { readonly n: int32; constructor(n: int32) { this.n = n; } }
class Two { readonly a: Box; readonly b: Box; constructor() { this.a = new Box(1); this.b = new Box(2); } }
function second({ b }: Two): borrow<Box> { return b; }
export function run(): int32 { const two = new Two(); return second(two).n; }