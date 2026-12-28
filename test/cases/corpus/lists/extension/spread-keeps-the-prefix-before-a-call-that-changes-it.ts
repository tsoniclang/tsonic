function change(a: mut<int32[]>): int32 { a[0] = 8; a.push(9); return 3; }
export function run(): int32 {
    let a: int32[] = [1, 2]; a = [...a, change(a)];
    return a[0] * 100 + a[1] * 10 + a[2];
}