import { FunctionAst, TypeAst, TypeReference } from "foreign";
function make<T>(x:T):int32{return code<(x:T)=>int32>({text:"x=>{const label=\"𝄞\";return absent;}",types:[]})(x);}
function one<T>(x:T):int32{return make<T>(x);}
function two<T>(x:T):int32{return one<T>(x);}
export function run():int32{return two<int32>(2)+two<string>("b");}