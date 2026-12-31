import { FunctionAst, TypeAst, TypeReference } from "foreign";
const adult: ast<(v: int32) => boolean> = v => v >= 18;
const bad: ast<(v: int32) => boolean> = v => { return v > 0; };
