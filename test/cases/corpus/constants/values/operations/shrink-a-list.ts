function work(): int32 {
    let xs: int32[] = [2, 4, 6, 8];
    xs.resize(1, 0);
    return int32(xs.count) * 10 + xs[0];
}
const answer: int32 = work();
export function run(): int32 { return answer; }
export function direct(): int32 { return work(); }