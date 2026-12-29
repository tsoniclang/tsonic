import { BasicType, FunctionAst, RecordType, TypeAst, TypeReference, UnionType } from "common:ast";
function name(t:TypeAst):string{if(is<BasicType>(t))return t.name;throw new Error("need basic");}
function labels(t:TypeAst):string{if(!is<UnionType>(t))throw new Error("union");let names="";for(const m of t.members){const r=ast(m);if(!is<RecordType>(r))throw new Error("record");names+=name(ast(r.fields[0].type))+`${r.fields.len()}`;}return names;}
export function run():string{return comptime(labels(ast<{a:boolean,b:int32} | {a:int32} | {a:string}>()));}