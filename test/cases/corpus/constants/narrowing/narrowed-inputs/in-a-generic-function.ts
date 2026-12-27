function p(n: uint32): uint32 { return n; }
function any<T>(value: T): uint32 { const x: uint32 | null = 3; if (x !== null) { return comptime(p(x)); } return 1; }
export function run(): uint32 { return any<string>("a"); }