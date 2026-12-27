function g(): uint32 { return 3; }
export function f(): uint32 { return 1 + comptime(g()); }