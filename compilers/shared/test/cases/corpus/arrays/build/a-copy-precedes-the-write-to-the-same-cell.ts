function take(first: owned<int32>, next: mut<int32>): int32 { next += 1; return first; }
export function run(flag: boolean): int32 {
    let a: int32[2] = [3, 4];
    let b: int32[2] = [7, 8];
    const made: int32[1] = [a[0]];
    const first = take((flag ? a : b)[0], a[0]);
    return 100 * made[0] + 10 * first + a[0];
}