function see(n: int32): void {}
class T { v: int32; constructor(v: int32) { this.v = v; } @finish end(this: owned<T>): void { } }
function f(): void { const t = new T(1); const k = (): int32 => t.v; see(k()); move(t).end(); }
export function main(): void {}