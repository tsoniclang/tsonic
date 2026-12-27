function f(): uint32 | null { return null; }
export function run(): uint32 { return comptime(f()) ?? 7; }