function rest(xs: Slice<int32>): borrow<Slice<int32>, xs> { const [, high] = xs.split(1); return high; }
export function run(): int32 { const xs: int32[] = [1, 2, 3]; return rest(xs)[0]; }