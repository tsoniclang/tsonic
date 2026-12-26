import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import { Bound } from "@core/operations/compute";
import type { OperationId } from "@core/operations/operation";
import { is, type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { builtAdd, builtCount, builtReserve, type BuiltIn } from "@types/builtins/operations";
import { Builtin, type Expression, TextValue } from "../../tree/expression.js";
import { Evaluate } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { placeText } from "../frame/link.js";
import { operand } from "../slots/operand.js";

export function listFunction(op: BuiltIn): string | null {
    if (op.same(builtCount)) return "tsonic_runtime::list::length";
    if (op.same(builtAdd)) return "tsonic_runtime::list::add";
    if (op.same(builtReserve)) return "tsonic_runtime::list::reserve";
    return null;
}

export function bound(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, id: OperationId): Evaluate | null {
    const operation = code.body.rows.operations.at(id);
    const row = operation.operation;
    if (!is<Bound>(row)) return null;
    const index = operand(tree, frame, program, code, row.index);
    if (index === null) return null;
    const length = operand(tree, frame, program, code, row.length);
    if (length === null) return null;
    let args = new IdList<Expression>();
    args.append(index);
    args.append(length);
    args.append(tree.expressions.add(new TextValue(placeText(program, operation.origin), false)));
    const run = tree.expressions.run(args);
    return new Evaluate(tree.expressions.add(new Builtin("tsonic_runtime::slice::check", run, true)));
}
