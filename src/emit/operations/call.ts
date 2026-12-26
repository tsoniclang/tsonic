import { Id } from "@base/identity/id";
import type { BodyRows } from "@core/bodies/body";
import { builtError } from "@types/builtins/operations";
import { createError } from "../values/shared.js";
import { BuiltInTarget, type Call } from "@core/operations/call";
import type { InstanceKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { Invoke } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { whole } from "../slots/operand.js";

export function call(program: Program, rows: BodyRows, operation: Call): Assign | null {
    const target = operation.target;
    if (is<BuiltInTarget>(target) && target.operation.same(builtError)) return createError(program, rows, operation);
    if (!is<Id<InstanceKey>>(target)) return null;
    let invoke = new Invoke(target.position);
    for (let i: uint32 = 0; i < operation.inputs.count; i += 1) {
        const argument = rows.taken.at(rows.pool.at(operation.inputs, i));
        const value = whole(program, argument);
        if (value === null) return null;
        invoke.arguments.add(move(value));
    }
    const result = operation.result;
    return new Assign(result === null ? null : result.position, move(invoke));
}
