import { FunctionAst, TypeAst, TypeReference } from "foreign";
class User { age: int32; constructor(age: int32) { this.age = age; } }
function columns(type: TypeAst, before: string): string { return before; }
function header<T>(): string { return columns(ast<T>(), ""); }
function good<T>(): string { return comptime(columns(ast<T>(), "")); }
function helper(type: TypeAst): string { return columns(type, "") + columns(ast<User>(), ""); }
export function run(): string { return columns(ast<User>(), "a"); }