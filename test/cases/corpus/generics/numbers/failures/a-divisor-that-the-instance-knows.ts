function f<T extends int8 | int32>(x: T): T { const two: T = 2; try { return x / two; } catch (e) { return 9; } }
export function run(): int32[] { return [f(int32(8)), int32(f(int8(-8)))]; }