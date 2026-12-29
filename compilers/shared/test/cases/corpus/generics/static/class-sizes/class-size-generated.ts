import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Ring<N extends comptime<uint32>>  { static readonly size: uint32 = N * 2; width(): uint32 { return code<() => uint32>({text: "() => Ring.size", types: []})(); } }
export function run(): uint32 { return new Ring<4>().width(); }