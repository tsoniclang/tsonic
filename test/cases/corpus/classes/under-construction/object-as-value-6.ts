class P implements Copyable { n: int32; constructor() { this.n = 1; const a: P = this; } clone(): P { return new P(); } }
export function f(): void { new P(); }