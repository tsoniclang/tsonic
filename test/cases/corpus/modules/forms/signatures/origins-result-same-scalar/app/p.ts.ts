export function f(a: string, b: string): borrow<string, a> { return a; }
export function run(): string { return copy(f("left", "right")); }