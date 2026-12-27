export function field(p: { é: int32 }): int32 { return p.é; }
export function read(n: int32): int32 { return field({ é: n }); }