import { FunctionAst, TypeAst, TypeReference } from "foreign";
function first():uint32{const f=code<()=>uint32>({text:"()=>9",types:[]});return 2;}
function middle():uint32{return first();}
function last():uint32{return middle();}
const n:uint32=false?last():3;
export function run():uint32{return n;}