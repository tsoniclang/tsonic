import { FunctionAst, TypeAst, TypeReference } from "foreign";
function w(q:ast<(v:int32)=>boolean>):int32{return 1;}
function make():(x:int32)=>boolean{return (x)=>x>0;}
export function run():int32{return w(make());}