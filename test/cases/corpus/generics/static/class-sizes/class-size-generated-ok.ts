import { FunctionAst, TypeAst, TypeReference } from "foreign";
function emit<K extends comptime<uint32>>(): uint32 { return code<() => uint32>({ text: "() => K", types: [] })(); }
class Ring<N extends comptime<uint32>>  { static readonly size: uint32 = N * 2; width(): uint32 { return emit<Ring.size>(); } }
export function run(): uint32 { return new Ring<4>().width(); }