const size: uint32 = 4;
export function run(): uint32 { const f = ({ n }: { n: uint8[size] }): uint32 => uint32(n[3]); return f({ n: [1, 2, 3, 4] }); }