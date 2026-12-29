function sum(text: string): uint32 { let all: uint32 = 0; for (const c of text) all += c.code; return all; }
const total: uint32 = sum("ab😀");
export function run(): uint32 { return total; }