import { FunctionAst, TypeAst, TypeReference } from "foreign";
const size: uint32 = 4;
function q(f: ast<(x: uint8[4]) => uint8>): uint32 { return 1; }
export function run(): uint32 { return q((x: uint8[size]) => 1); }