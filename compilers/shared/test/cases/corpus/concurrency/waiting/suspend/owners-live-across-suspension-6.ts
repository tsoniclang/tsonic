async function pau(): Task<int32> { return 1; }
interface I { m(): int32; }
class C implements I { m(): int32 { return 1; } }
async function f(): Task<int32> { const i: I = new C(); await pau(); return i.m(); }
export function main(): void {}