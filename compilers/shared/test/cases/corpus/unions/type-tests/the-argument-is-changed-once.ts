function change(value: mut<int32>): int32 { value += 1; return value; }
export function run(): int32 {
    let n: int32 = 7;
    if (is<int32>(change(n))) return n;
    return 0;
}