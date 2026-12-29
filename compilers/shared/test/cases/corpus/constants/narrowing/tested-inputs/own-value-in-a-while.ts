function each(f: () => uint32): uint32 { return f(); }
export function run(): uint32 { const n: uint32 = comptime(each(() => { while (n === 1) { return 1; } return 2; })); return n; }