import { Id } from "@base/identity/id";
import type { BodyRows } from "@core/bodies/body";
import type { Call } from "@core/operations/call";
import { type Constant, TextConstant } from "@core/storage/constant";
import type { Program } from "@program/rows/program";
import { Failure } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";

export function createError(program: Program, rows: BodyRows, operation: Call): Assign | null {
    const result = operation.result;
    if (result === null || operation.inputs.count !== 1) return null;
    const argument = rows.taken.at(rows.pool.at(operation.inputs, 0));
    if (!is<Id<Constant>>(argument)) return null;
    const text = program.rows.constants.at(argument);
    if (!is<TextConstant>(text)) return null;
    return new Assign(result.position, new Failure(text.value));
}
