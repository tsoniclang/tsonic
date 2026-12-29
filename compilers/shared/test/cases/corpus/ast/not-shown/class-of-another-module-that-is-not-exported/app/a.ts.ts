import { FunctionAst, TypeAst, TypeReference } from "foreign";
import { Good, Wrong } from "./c.ts";
function count(type: TypeAst): uint32 { return 1; }
const good = comptime(count(ast<Good>()));
const wrong = comptime(count(ast<Wrong>()));
export function run(): uint32 { return good + wrong; }