type A = { a: int32 }; type B = { b: int32 }; type C = { c: int32 }; type D = { a: int32, c: int32 };
type U = A | B | C;
function f(x: U, y: U, n: int32): int32 { if (!has<A>(y)) return 1; const z: U = y; let w: U; w = z; if (has<B>(w)) return 99; return 2; }
function all(n: int32): string { let out = ""; const each: U[] = [{ a: 1 }, { b: 2 }, { c: 3 }]; for (const y of each) for (const x of each) out = `${out}${f(x, y, n)}`; return out; }
export function run(): string { return `${all(1)} ${all(0)}`; }