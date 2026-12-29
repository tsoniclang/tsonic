function f<N extends comptime<uint32>>(a: int32[N], ...v: int32[N]): void {}
export function run(): void { f([1, 2], 3); }