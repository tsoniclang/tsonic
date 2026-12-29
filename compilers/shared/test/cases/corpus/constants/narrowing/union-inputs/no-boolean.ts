function bo(x: boolean | null): uint32 { return x === null ? 7 : x ? 1 : 0; }
export function run(): uint32 { const x: boolean | null = null; return comptime(bo(x)); }