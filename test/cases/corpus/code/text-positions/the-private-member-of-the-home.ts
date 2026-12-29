import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Secret{private hidden:int32;constructor(){this.hidden=4;}}
export function run():int32{const f=code<(x:Secret)=>int32>({text:"x=>x.hidden",types:[]});return 1;}