function each(f: (x: uint8[4]) => uint8): uint8 { return 1; }
function each(f: (x: string) => uint8): uint8 { return 1; }
export function run(n: uint32): void { while (true) { each((x: uint8[n]) => 1); } }