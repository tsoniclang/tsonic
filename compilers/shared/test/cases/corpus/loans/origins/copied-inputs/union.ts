function f(a: int32 | string, b: mut<int32 | string>): boolean { b = "y"; return is<string>(a); }
export function run(): boolean { let u: int32 | string = 1; return f(u, u); }