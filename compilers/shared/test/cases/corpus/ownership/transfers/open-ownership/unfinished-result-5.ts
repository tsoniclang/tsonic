class W<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } }
export function f<T>(n: owned<W<Task<T>>>): void { }