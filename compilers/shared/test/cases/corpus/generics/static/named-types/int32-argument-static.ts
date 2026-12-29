const BIG: boolean = true;
function takes(n: int32): int32 { return n; }
export function run(): int32 {
    const n = BIG ? 2 : 5;
    const a = new int32[n]();
    return takes(n);
}