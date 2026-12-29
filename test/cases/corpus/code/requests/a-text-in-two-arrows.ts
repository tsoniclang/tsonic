import { FunctionAst, TypeAst, TypeReference } from "foreign";
function invoke(h: () => string): string { return h(); }
function name(): string { return "x => x"; }
function go<T>(): string {
    return code<(x: string) => string>({ text: invoke(() => invoke(() => comptime(name()))), types: [] })("own");
}
export function run(): string { return go<int32>(); }