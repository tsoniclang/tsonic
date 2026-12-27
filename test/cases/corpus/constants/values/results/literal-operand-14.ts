const u: uint32 = 1 + comptime(2);
export function f(): uint32 { return u; }