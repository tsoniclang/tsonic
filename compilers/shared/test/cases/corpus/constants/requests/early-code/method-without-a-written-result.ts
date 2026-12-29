interface I { n(): int32; }
class A implements I { constructor() {} n(): int32 { return h(); } }
function h() { return int32(6); }
function g<T extends I>(x: T): int32 { return x.n(); }
function made(): int32 { return g(new A()); }
const m: uint32 = uint32(made());
function z(): int32[m] { return new int32[m](); }
export function run(): uint32 { return m; }