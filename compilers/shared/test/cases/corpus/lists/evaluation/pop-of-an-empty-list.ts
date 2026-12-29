function made(): uint32 { let a: string[] = []; return a.pop() === null ? 7 : 8; }
const n: uint32 = comptime(made());
export function run(): void { const a: int32[n] = []; }