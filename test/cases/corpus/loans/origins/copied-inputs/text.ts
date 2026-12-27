function f(a: string, b: mut<string>): string { b = "y"; return a; }
export function run(): string { let s = "x"; return f(s, s) + s; }