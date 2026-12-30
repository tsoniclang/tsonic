function bump(n: mut<int32>): int32 {
    n += 10;
    return 1;
}
function observe(n: mut<int32>): boolean {
    return n < bump(n);
}
export function run(): boolean {
    let n: int32 = 0;
    return observe(n);
}
