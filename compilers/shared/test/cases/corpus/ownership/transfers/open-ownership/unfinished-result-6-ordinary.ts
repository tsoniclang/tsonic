class W<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } }
export function f<T>(n: owned<W<T>>): void { }
function request(v: owned<W<int32>>): void { f<int32>(move(v)); }
