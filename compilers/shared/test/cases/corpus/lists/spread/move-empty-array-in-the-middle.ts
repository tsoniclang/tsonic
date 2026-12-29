export function run(): int32 {
    const empty = new int32[0]();
    const xs = [4, ...move(empty), 3];
    return xs[0] * 10 + xs[1];
}