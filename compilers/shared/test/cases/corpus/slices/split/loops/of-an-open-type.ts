function middle<T extends Copy>(xs: Slice<T>): T { const [, high] = xs.split(xs.len() / 2); return high[0]; }
export function run(): int32 { return middle([1, 2, 3]) * 10 + middle([4, 5].slice(0)); }