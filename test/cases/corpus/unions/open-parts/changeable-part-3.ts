class B { m: int32; constructor(m: int32) { this.m = m; } }
function set<T extends ImplicitlyCopyable>(x: mut<T>, to: T): void { x = copy(to); }
function go<T extends ImplicitlyCopyable>(v: mut<T | B>, to: T): void { if (is<B>(v)) return; set(v, to); }
export function f(): void {}