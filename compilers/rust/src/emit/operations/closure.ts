import type { OperationId } from "@core/operations/operation";
import { concat } from "../../platform/format.js";
import type { Selection } from "@program/targets/selection/selection";
import { bodyExecutor, valueExecutor } from "../../layout/driver.js";
import { localField } from "../../layout/class.js";
import { Arity, ArrowForm } from "../../tree/type.js";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import { ClosureBuild } from "@core/operations/build";
import type { Program } from "@program/rows/program";
import { is, type borrow, type mut, type uint32 } from "@platform/core";
import { arrowPath, closureName } from "../../selection/names.js";
import { environmentName } from "../../layout/environment.js";
import { invocationEffect } from "../adapters/plain.js";
import { Forms } from "../types/typing.js";
import { Captured, Initializer, FunctionValue, ObjectValue } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { jobArgument } from "./argument.js";
import { taken } from "../slots/operand.js";

export class Closures {
    private readonly frame: borrow<Frame, frame>;
    constructor(frame: Frame) {
        this.frame = frame;
    }

    make(tree: mut<Tree>, program: Program, code: Verified, operation: OperationId): Assign | null {
        const frame = this.frame;
        const row = code.body.row(operation).operation;
        if (!is<ClosureBuild>(row)) {
            return null;
        }
        const body = program.closure(row.body);
        if (row.captures.count !== body.code.body.captures.count) {
            return null;
        }
        const id = body.type;
        const selection: borrow<Selection> = frame.layout.selection;
        const selected = selection.bodies.closure(row.body);
        const effect = invocationEffect(new Forms(program, frame.layout), body, selected);
        const native = frame.layout.environments.transferred(frame.uses.body, row.result.position);
        const job = frame.layout.environments.job(frame.uses.body, row.result.position);
        const exclusive = frame.layout.environments.exclusive(selected);
        const carrier = exclusive ? "exclusive-job" : job ? "job" : "once";
        let form = native ? new ArrowForm(!job, carrier, false, false, false) : frame.layout.arrow(program, id);
        form.independent = frame.layout.environments.independent(id, selected);
        const arity = new Arity(
            body.signature.inputs.count,
            valueExecutor(selection, id),
            bodyExecutor(selection, selected),
        );
        const value = new FunctionValue(arrowPath(id), closureName(row.body), arity, effect, form);
        if (row.captures.count === 0) {
            return new Assign(frame.name(row.result), tree.expressions.add(value));
        }
        let fields = new IdList<Initializer>();
        for (let i: uint32 = 0; i < row.captures.count; i += 1) {
            const field = code.body.capture(code.body.at(row.captures, i));
            const input = taken(tree, frame, program, field.value);
            if (input === null) {
                return null;
            }
            const slot = body.code.body.slot(body.code.body.at(body.code.body.captures, i));
            const capturedJob = frame.layout.environments.job(
                selected,
                body.code.body.at(body.code.body.captures, i).position,
            );
            const stored = job || capturedJob ? jobArgument(tree, frame, program, slot, input) : input;
            fields.append(tree.initializers.add(new Initializer(localField(i), stored)));
        }
        const name = concat("crate::tsonic_types::", environmentName(row.body));
        const run = tree.initializers.run(fields);
        const object = tree.expressions.add(new ObjectValue(name, run, false));
        const captured = new Captured(
            value,
            environmentName(row.body),
            object,
            frame.layout.environments.local(selected),
        );
        return new Assign(frame.name(row.result), tree.expressions.add(captured));
    }
}
