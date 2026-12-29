interface Show { show(n: int32): int32; }
class A implements Show { show(s: string): int32 { return 1; } show(n: int32): int32 { return n; } show(n: int32, m: int32): int32 { return 3; } }
function f(s: Show): int32 { return s.show(5); }
function g<T extends Show>(s: T): int32 { return s.show(6); }
export function run(): int32 { const a = new A(); return f(a) * 100 + g(a) * 10 + a.show(""); }