type One<T> = T;
class A<F extends typefn<1>, T> { f: F<T>[]; constructor() { this.f = []; } }
function same<F extends typefn<1>, T>(a: owned<A<F, T>>): A<F, T> { return move(a); }
export function run(n: int32): int32 { let a = new A<One, int32>(); a.f.push(n); return same<One, int32>(move(a)).f[0]; }