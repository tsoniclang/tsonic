interface Show { show(n: int32): int32; }
class A implements Show { n: int32; constructor() { this.n = 1; } show(s: string): int32 { return 1; } show(this: mut<A>, n: int32): int32 { return 2; } }