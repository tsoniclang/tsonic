function f(): uint32 | null { return 3; }
export function run(): uint32 { return comptime(f()) ?? 7; }