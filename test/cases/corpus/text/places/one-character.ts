const a: uint32 = "é".code; const b: uint32 = "€".code; const c: uint32 = "😀".code;
export function run(): uint32 { return a + b + c; }