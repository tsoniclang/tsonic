function bump(n: mut<int32>): int32 {
    n += 10;
    return 1;
}
function observe(n: mut<int32>): string {
    return `${n} ${bump(n)}`;
}
export function run(): string {
    let n: int32 = 1;
    return observe(n);
}
