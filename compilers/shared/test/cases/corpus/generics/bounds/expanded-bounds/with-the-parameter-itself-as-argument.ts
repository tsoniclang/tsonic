interface Less<T> { less(other: T): boolean; }
class A implements Less<A> { n: int32; constructor(n: int32) { this.n = n; } less(other: A): boolean { return this.n < other.n; } }
type N<X> = Less<X> | Less<X>;
function f<X extends N<X>>(x: X, y: X): boolean { return x.less(y); }
export function run(): boolean { return f(new A(1), new A(2)); }