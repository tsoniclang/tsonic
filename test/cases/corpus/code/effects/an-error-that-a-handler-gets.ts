import { FunctionAst, TypeAst, TypeReference } from "foreign";
function f(x: int32): int32 { return code<(x: int32) => int32>({ text: "x => { if (x > 2) throw new Error('high'); return x; }", types: [] })(x); }
function safe(x: int32): int32 { try { return f(x); } catch { return 9; } }
export function run(): int32 { return safe(1) * 10 + safe(3); }