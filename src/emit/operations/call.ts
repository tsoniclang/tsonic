import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import type { Call } from "@core/operations/call";
import type { InstanceKey } from "@core/storage/key";
import { is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { moduleName } from "../../selection/modules.js";
import { functionName } from "../../selection/names.js";
import { type Expression, Invoke } from "../../tree/expression.js";
import { Assign, Evaluate, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { taken } from "../slots/operand.js";

export function call(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, row: Call): Statement | null {
    const target = row.target;
    if (!is<Id<InstanceKey>>(target)) return null;
    let args = new IdList<Expression>();
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        const input = code.body.rows.taken.at(code.body.rows.pool.at(row.inputs, i));
        const value = taken(tree, frame, program, input);
        if (value === null) return null;
        args.append(value);
    }
    const module = moduleName(program.rows.instances.at(target).module);
    const run = tree.expressions.run(args);
    const invocation = tree.expressions.add(new Invoke(module, functionName(target), run));
    const result = row.result;
    if (result === null) return new Evaluate(invocation);
    return new Assign(frame.name(result), invocation);
}
