class B { m: int32; constructor(m: int32) { this.m = m; } }
function set<T extends Copy>(x: mut<T>, to: T): void { x = to.clone(); }
function go<T extends Copy>(v: mut<T | B>, to: T): void { if (is<B>(v)) return; set(v, to); }
export function f(): void {}