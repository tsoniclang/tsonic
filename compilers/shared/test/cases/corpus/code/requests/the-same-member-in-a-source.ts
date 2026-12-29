import { FunctionAst, TypeAst, TypeReference } from "foreign";
import { S } from "g";
class K { constructor() {} other(): int32 { return 1; } }
function own(k: K): int32 { return k.other(); }
export function run(s: S): int32 { return code<(s: S) => int32>({ text: "s => s.other()", types: [] })(s); }