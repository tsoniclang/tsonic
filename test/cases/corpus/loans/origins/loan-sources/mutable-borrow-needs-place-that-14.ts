class P { v: int32; constructor(v: int32) { this.v = v; } }
function f(p: P | null): void { let a: mut<P> = p ?? new P(1); }
export function main(): void {}