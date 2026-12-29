async function wait(): Task<void> {}
export async function run(xs: int32[]): Task<int32> { const [low, high] = xs.split(1); await wait(); return high[0]; }