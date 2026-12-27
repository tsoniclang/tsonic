type A = { a: int32 }; type B = { b: int32 }; type C = { c: int32 }; type D = { a: int32, c: int32 };
type U = A | B | C;
function f<T extends ImplicitlyCopyable>(x: T, y: T, n: int32): int32 { if (!has<A>(y) || !has<B>(x)) return 1; let z: T; z = n > 0 ? x : y; if (has<C>(z)) return 99; return has<A>(z) ? 2 : 3; }
function all(n: int32): string { let out = ""; const each: U[] = [{ a: 1 }, { b: 2 }, { c: 3 }]; for (const y of each) for (const x of each) out = `${out}${f<U>(x, y, n)}`; return out; }
export function run(): string { return `${all(1)} ${all(0)}`; }