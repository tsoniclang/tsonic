export function run(count: int32): int32 {
    let total: int32 = 0;
    let i: int32 = 0;
    let next: int32 = 1;
    for (; i < count; next = i + 1) {
        let fresh: int32 = 3;
        total = 10 * total + move(next) + move(fresh);
        i += 1;
    }
    return total;
}