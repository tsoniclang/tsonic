import { FunctionAst, TypeAst, TypeReference } from "foreign";
function first():uint32{const f=code<()=>uint32>({text:"()=>9",types:[]});return 2;}
function middle():uint32{return first();}
function last():uint32{return middle();}
export function run():int32{return code<()=>int32>({text:false&&last()===2?"()=>1":"()=>5",types:[]})();}