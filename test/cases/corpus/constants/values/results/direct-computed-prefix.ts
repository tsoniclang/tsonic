function f(): int32[] { return [1, 2]; }
export function run(): int32[] { return [0, ...comptime(f())]; }