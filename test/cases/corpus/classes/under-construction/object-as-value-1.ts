class P implements Copyable { constructor() { const a: P = this; } clone(): P { return new P(); } }
export function f(): void { new P(); }