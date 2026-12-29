interface Show { show(n: int32): int32; }
class A implements Show { show(s: string): int32 { return 1; } show(n: int32): string { return ""; } }