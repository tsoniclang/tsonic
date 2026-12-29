const a: uint32 = char("é").code; const b: uint32 = char("€").code; const c: uint32 = char("😀").code;
export function run(): uint32 { return a + b + c; }