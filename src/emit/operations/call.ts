import { Id } from "@base/identity/id";
import type { BodyRows } from "@core/bodies/body";
import { builtError } from "@types/builtins/operations";
import { createError } from "../values/shared.js";
import { BuiltInTarget, type Call } from "@core/operations/call";
import type { InstanceKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { mode } from "../slots/variable.js";
import { Reference, Invoke } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import { whole } from "../slots/operand.js";

export function call(program: Program, rows: BodyRows, operation: Call): Assign | null {
    const target = operation.target;
    if (is<BuiltInTarget>(target) && target.operation.same(builtError)) return createError(program, rows, operation);
    if (!is<Id<InstanceKey>>(target)) return null;
    const signature = program.rows.instances.at(target).signature;
    let invoke = new Invoke(target.position);
    invoke.address = !signature.content.owned();
    for (let i: uint32 = 0; i < operation.inputs.count; i += 1) {
        const argument = rows.taken.at(rows.pool.at(operation.inputs, i));
        let value = whole(program, argument);
        if (value === null) return null;
        const input = program.rows.inputs.at(program.rows.pool.at(signature.inputs, i));
        if (is<Reference>(value) && input.content.owned() && program.rows.shared(input.type)) value.take = true;
        invoke.modes.add(is<Reference>(value) ? mode(input.content) : "");
        invoke.arguments.add(move(value));
    }
    const result = operation.result;
    let assign = new Assign(result === null ? null : result.position, move(invoke));
    assign.bind = !signature.content.owned();
    assign.install = signature.content.owned() && program.rows.shared(signature.result);
    return move(assign);
}
