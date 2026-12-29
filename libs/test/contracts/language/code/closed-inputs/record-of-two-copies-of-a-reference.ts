import { FunctionAst, ListType, TypeAst, TypeReference } from "common:ast";
function ref(t:TypeAst):TypeReference{if(is<ListType>(t))return t.element;throw new Error("need list");}
function pair(r:TypeReference):{text:string,types:TypeReference[]}{return {text:"<L,R>(x:L):R=>x",types:[r.clone(),r.clone()]};}
export function run():int32{return code<(x:int32)=>int32>(pair(ref(ast<int32[]>())))(8);}