import { FunctionAst, RecordType, TypeAst, TypeReference } from "common:ast";
function text(t:TypeAst):string{if(is<RecordType>(t))return t.fields[0].name;return "none";}
export function run():string{return comptime(text(ast<{z:int32,a:string}>()));}