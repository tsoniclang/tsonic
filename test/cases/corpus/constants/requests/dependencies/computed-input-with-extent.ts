import { FunctionAst, TypeAst, TypeReference } from "foreign";
function count(): uint32 { return 3; }
const size: uint32 = count();
function read(): uint32 { return code<(x: uint8[]) => uint32>({ text: "(x: uint8[size]) => uint32(x[size - 1])", types: [] })([2]); }