function f<T extends int64 | float64>(x: T): T { return 9007199254740993; }
export function run(): boolean[] { return [f(1.0) === 9007199254740992.0, f(int64(1)) === 9007199254740993]; }