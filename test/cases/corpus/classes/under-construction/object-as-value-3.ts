class P { n: int32; constructor() { this.n = 1; const a = this; } }
export function f(): void { new P(); }