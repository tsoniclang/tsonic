function advance(n: mut<int32>): int32 { n += 1; return n; }
function apply(before: int32, slot: mut<int32>): int32 {
    slot += 1;
    return 10 * before + slot;
}
export function run(): int32 {
    let n: int32 = 3;
    const first = apply(advance(n), n);
    return 10 * first + advance(n);
}