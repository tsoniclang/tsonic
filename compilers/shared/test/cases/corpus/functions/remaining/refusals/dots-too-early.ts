function f(a: int32, ...v: Slice<int32>): void {}
export function run(): void { const l: int32[] = [1]; f(...l); }