class B { m: int32; constructor(m: int32) { this.m = m; } }
interface S { area(): int32; }
function set<T extends S>(x: mut<T>): void {}
function go<T extends S>(v: mut<T | B>): void { if (is<B>(v)) return; set(v); }
export function f(): void {}