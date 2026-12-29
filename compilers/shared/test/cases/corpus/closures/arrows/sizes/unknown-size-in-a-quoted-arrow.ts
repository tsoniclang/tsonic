import { FunctionAst, TypeAst, TypeReference } from "foreign";
const size: uint32 = 4;
function q<T>(value: T, f: ast<(x: T) => uint8>): uint32 { return 1; }
export function run(n: uint32): uint32 { const xs: uint8[4] = [1, 2, 3, 4]; return q(xs, (x: uint8[n]) => 1); }