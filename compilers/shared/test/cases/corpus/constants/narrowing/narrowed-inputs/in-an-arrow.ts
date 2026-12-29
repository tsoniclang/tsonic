function p(n: uint32): uint32 { return n; }
export function run(): uint32 { const x: uint32 | null = 3; const f = (): uint32 => comptime(x === null ? 1 : p(x)); return f(); }