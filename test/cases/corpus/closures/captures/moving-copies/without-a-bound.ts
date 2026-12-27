function same<T>(x: T, y: T): boolean { return true; }
export function f<T>(x: owned<T>): boolean { const g = move(() => same(x, x)); return same(x, x); }