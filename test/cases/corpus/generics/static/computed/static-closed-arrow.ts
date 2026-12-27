function size<K extends comptime<uint32>>(): uint32 { return K; }
export function run(): uint32 { const n = 4; const g = (): uint32 => size<n>(); return g(); }