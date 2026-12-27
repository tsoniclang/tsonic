class K { @finish end(this: owned<K>): void {} }
interface I { m(): int32; }
class C implements I { m(): int32 { return 1; } }
function f(i: owned<I>): void { const k = new K(); { const h: I = move(i); } move(k).end(); }
export function main(): void {}