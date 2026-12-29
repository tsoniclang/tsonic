import { FunctionAst, TypeAst, TypeReference } from "foreign";
function count(): uint32 { return 3; }
const size: uint32 = count();
export function run(): uint32 { return code<(x: uint8[3]) => uint32>({ text: "(x: uint8[size]) => uint32(x[size - 1])", types: [] })([1, 2, 3]); }