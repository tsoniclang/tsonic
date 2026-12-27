class Tx { n: int32; constructor(n: int32) { this.n = n; } @finish commit(this: owned<Tx>): void { } }
function f<T>(n: owned<Task<T>>): void { }
export function g(own: owned<Task<Tx>>): void { f<Tx>(move(own)); }