import { FunctionAst, TypeAst, TypeReference } from "foreign";
const minimum = 18;
const adult: ast<(v: int32) => boolean> = v => v >= minimum;
