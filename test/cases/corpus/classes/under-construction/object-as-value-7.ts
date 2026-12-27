class P { n: int32; constructor() { this.n = 1; take(move(this)); } }
function take(p: P): void {}
export function f(): void { new P(); }