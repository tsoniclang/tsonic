interface Sized<T = int32> { size(): T; }
class A implements Sized { constructor() {} size(): int32 { return 6; } }
class B implements Sized<string> { constructor() {} size(): string { return "b"; } }
function of<S extends Sized>(s: S): int32 { return s.size(); }
export function run(): int32 { return of(new A()); }
export function f(): int32 { return of(new B()); }