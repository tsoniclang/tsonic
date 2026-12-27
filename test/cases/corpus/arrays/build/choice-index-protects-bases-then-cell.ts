function touch(first: int32, second: mut<int32>): int32 {
    second += 1; return first;
}
export function run(flag: boolean, n: int32): int32 {
    let x: int32[2] = [n, 4];
    let y: int32[2] = [n, 7];
    const chosen: int32 = touch((flag ? x : y)[1], x[0]);
    return chosen + x[0];
}