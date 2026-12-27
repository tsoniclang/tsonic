export function run(flag: boolean): int32 {
    const empty: int32[0] = [];
    const made: int32[3] = new int32[3]();
    return int32(empty.slice(0).count + made.slice(0).count) + made[2] + (flag ? 1 : 0);
}