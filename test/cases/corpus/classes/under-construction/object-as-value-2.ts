class P implements Clone { read(): P { const a: P = this; return a; } clone(): P { return new P(); } }
export function f(): void { new P(); }