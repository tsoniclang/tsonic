function t(b: boolean): boolean { return b; }
export function run(): uint32 { const b: boolean = b ? true : false; const d: boolean = comptime(t(true)); return d ? 1 : 2; }