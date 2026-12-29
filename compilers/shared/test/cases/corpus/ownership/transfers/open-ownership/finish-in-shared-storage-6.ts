@reference class M<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } }
class Box<T> { inner: M<T> | null; constructor(inner: owned<M<T> | null>) { this.inner = move(inner); } clear(this: mut<Box<T>>): void { this.inner = null; } }
export function g(n: int32): boolean { let b = new Box<int32>(new M<int32>(n)); b.clear(); return b.inner === null; }