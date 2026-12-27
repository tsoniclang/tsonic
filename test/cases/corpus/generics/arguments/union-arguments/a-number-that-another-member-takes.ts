function f<T>(a: T | int64, all: T[]): boolean { return is<int64>(a); }
export function run(): boolean { const s: string[] = []; const d: float64[] = []; return f(1, s) && !f(1.5, d) && !f(1.5, []); }