class P { static readonly size: uint32 = 4; }
export function run(): uint32 { const f = (): uint32 => P.size; return f(); }