import type { OperationId } from "@core/operations/operation";
import { Id } from "@base/identity/id";
import { CallableConstant, type Constant } from "@core/storage/constant";
import { is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { ArrowForm } from "../../tree/type.js";
import { plain } from "../adapters/plain.js";
import { FunctionValue, type Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { Forms } from "../types/typing.js";

export function jobAt(
    tree: mut<Tree>,
    frame: Frame,
    program: Program,
    operation: OperationId,
    input: uint32,
): Id<Expression> | null {
    const value = frame.layout.environments.namedJob(frame.uses.body, operation.position, input);
    if (value === null) {
        return null;
    }
    const row = program.value(new Id<Constant>(value));
    if (!is<CallableConstant>(row)) {
        return null;
    }
    const item = plain(new Forms(program, frame.layout), row);
    const form = new ArrowForm(false, "job", false, false, false);
    return tree.expressions.add(new FunctionValue(item.alias, item.path, item.arity, item.effect, form));
}
