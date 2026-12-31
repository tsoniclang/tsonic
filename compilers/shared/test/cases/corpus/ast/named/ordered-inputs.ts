import { FunctionAst, TypeAst, TypeReference } from "foreign";
import { ExpressionAst, OperationAst, WrittenValue } from "foreign";
function value(q: FunctionAst): string {
    const op: borrow<ExpressionAst> = q.result;
    if (is<OperationAst>(op)) {
        const right: borrow<ExpressionAst> = op.inputs[1];
        if (is<WrittenValue>(right)) return right.text;
    }
    return "";
}
function pair(a: ast<(v: int32) => boolean>, b: ast<(v: int32) => boolean>): string {
    return comptime(value(a)) + comptime(value(b));
}
function swap(a: ast<(v: int32) => boolean>, b: ast<(v: int32) => boolean>): string { return pair(b, a); }
const adult: ast<(v: int32) => boolean> = v => v >= 18;
export function run(): string {
    const other: ast<(v: int32) => boolean> = v => v >= 12;
    return pair(adult, other) + swap(adult, other) + pair(adult, adult);
}
