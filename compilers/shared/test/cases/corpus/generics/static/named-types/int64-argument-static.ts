const BIG: boolean = true;
function takes(n: int64): int64 { return n; }
export function run(): int64 {
    const n = BIG ? 2 : 5;
    const a = new int32[n]();
    return takes(n);
}