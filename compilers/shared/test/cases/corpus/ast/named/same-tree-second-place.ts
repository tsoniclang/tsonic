import { FunctionAst, TypeAst, TypeReference } from "foreign";
type Bad = { f: () => int32 };
const skipped: ast<(x: Bad) => boolean> = unused => true;
const predicate: ast<(x: Bad) => boolean> = value => true;
function use(q: ast<(x: Bad) => boolean>): uint32 { return comptime(q.inputs.len()); }
export function run(): uint32 { return use(predicate); }
