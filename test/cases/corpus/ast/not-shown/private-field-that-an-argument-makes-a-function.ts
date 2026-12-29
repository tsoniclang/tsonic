import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Box<T> { private inside: T[]; constructor() { this.inside = []; } }
function count(type: TypeAst): uint32 { return 1; }
const fine = comptime(count(ast<Box<Task<int32>>>()));
const wrong = comptime(count(ast<Box<() => int32>>()));
export function run(): uint32 { return fine + wrong; }