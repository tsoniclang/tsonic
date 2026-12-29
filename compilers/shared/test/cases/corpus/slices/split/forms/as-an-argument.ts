function f(xs: Slice<int32>): void {}
export function run(): int32 { const xs: int32[] = [1, 2, 3]; f(xs.split(1)); return 1; }