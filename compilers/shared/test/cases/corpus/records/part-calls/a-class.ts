class A<T> { f: T[]; constructor(v: owned<T>) { this.f = [move(v)]; } }
function make(): A<() => int32> { return new A<() => int32>(() => 1); }
export function run(): int32 { const [a, b] = [make(), make()]; return a.f[0]() + b.f[0](); }