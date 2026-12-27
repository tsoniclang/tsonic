async function wait(): Task<void> {}
export async function run(): Task<int32> { const xs: int32[] = [1, 2]; const [low, high] = xs.split(1); const n = high[0]; await wait(); return n; }