import { FunctionAst, TypeAst, TypeReference } from "foreign";
function first():uint32{const f=code<()=>uint32>({text:"()=>9",types:[]});return 2;}
function second():uint32{return code<()=>uint32>({text:"()=>2",types:[]})();}
const n:uint32=first()+second();
export function run():uint32{return n;}