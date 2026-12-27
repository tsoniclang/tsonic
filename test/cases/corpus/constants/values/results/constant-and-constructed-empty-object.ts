class Empty implements ImplicitlyCopyable { constructor() {} n(): int32 { return 7; } }
export function run(): int32 {
    const a = comptime(new Empty());
    const b = new Empty();
    return a.n() + b.n();
}