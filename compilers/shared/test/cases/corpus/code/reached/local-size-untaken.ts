import { FunctionAst, TypeAst, TypeReference } from "foreign";
function first():uint32{const f=code<()=>uint32>({text:"()=>9",types:[]});return 2;}
function middle():uint32{return first();}
function last():uint32{return middle();}
function width<N extends comptime<uint32>>():uint32{return N;}
export function run():uint32{const n:uint32=comptime(false?last():3);const a=new uint8[n]();return n;}