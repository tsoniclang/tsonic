interface Show { show(n: int32): int32; }
class A implements Show { show(n: int32): int32 { return n; } show(s: string): int32 { return 1; } }
export function f(s: Show): int32 { return s.show(""); }