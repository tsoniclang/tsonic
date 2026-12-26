import type { BodyRows } from "@core/bodies/body";
import type { Call } from "@core/operations/call";
import type { Program } from "@program/rows/program";
import { Failure, Reference, TextCall, TextLiteral } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { whole } from "../slots/operand.js";

export function createError(program: Program, rows: BodyRows, operation: Call, read: boolean): Assign | null {
    const result = operation.result;
    if (result === null || operation.inputs.count !== 1) return null;
    let value = whole(program, rows.taken.at(rows.pool.at(operation.inputs, 0)));
    if (is<TextLiteral>(value) && !read) return new Assign(result.position, new Failure(value.value));
    if (!is<Reference>(value)) return null;
    value.take = !read;
    let call = new TextCall(read ? "ErrorText" : "Error");
    call.arguments.add(move(value));
    let assign = new Assign(result.position, move(call));
    assign.install = read;
    return move(assign);
}
