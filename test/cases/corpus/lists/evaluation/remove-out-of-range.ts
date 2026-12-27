function made(): int32 { let a: int32[] = [1]; return a.remove(1); }
const n: int32 = comptime(made());