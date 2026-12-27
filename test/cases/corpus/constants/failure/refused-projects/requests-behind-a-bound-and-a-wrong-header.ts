const four: int32 = two() + 2; function two(): int32 { return 2; }
interface I { n(): int32; }
class A implements I { constructor() {} n(): int32 { return comptime(four + 1); } }
function g<T extends I>(x: T): int32 { return x.n(); }
function made(): int32 { return g(new A()); }
const m: uint32 = uint32(made());
function z(): int32[m] { return new int32[m](); }
export function run(): uint32 { return m; }
export function bad(x: Nope): int32 { return 1; }