function f(): int32[3] { return [0, 2, 0]; }
export function run(): int32[] { return [...comptime(f())]; }