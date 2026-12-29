import { BasicType, ClassType, FunctionAst, TypeAst, TypeReference } from "common:ast";
import { Map } from "common:collections";
function text(t: TypeAst): string { return is<BasicType>(t) ? t.name : "?"; }
function inspect(t: TypeAst): string {
    const map = ast<Map<string, int32>>();
    if (!is<ClassType>(t) || !is<ClassType>(map) || !t.sameDeclaration(map)) return "other";
    const key = t.arguments[0];
    const value = t.arguments[1];
    if (key === null || value === null) throw new Error("hidden map argument");
    return text(ast(key)) + ":" + text(ast(value));
}
const answer = comptime(inspect(ast<Map<string, int32>>()));
export function run(): string { return answer; }