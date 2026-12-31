import { FunctionAst, TypeAst, TypeReference } from "foreign";
const adult: ast<(v: int32) => boolean> = v => v >= 18;
export function run(): uint32 { return adult.inputs.len(); }
