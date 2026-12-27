@reference class B<T> {}
function same<T>(x: B<T>, y: B<T>): boolean { return x === y; }
export function f(): boolean { const b = new B<string>(); return same(b, b); }