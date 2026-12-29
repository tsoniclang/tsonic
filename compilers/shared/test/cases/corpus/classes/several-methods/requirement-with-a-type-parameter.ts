interface Pick { pick<T>(a: T, b: T): int32; }
class A implements Pick { pick<T>(a: T): int32 { return 1; } pick<T>(a: T, b: T): int32 { return 2; } }
function g<P extends Pick>(p: P): int32 { return p.pick<int32>(1, 2); }
export function run(): int32 { return g(new A()); }