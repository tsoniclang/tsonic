export function f(x: string, y: string): borrow<string, x> { return x; }
export function run(): string { return copy(f("left", "right")); }