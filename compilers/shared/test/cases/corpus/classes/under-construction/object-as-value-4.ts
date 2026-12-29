class P implements Copy { n: int32; constructor() { this.n = 1; const a: P = this; } }
export function f(): void { new P(); }