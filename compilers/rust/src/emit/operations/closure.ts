import type { Selection } from "@program/targets/selection/selection";
import { bodyExecutor, valueExecutor } from "../../machine/driver.js";
import { localField } from "../../layout/class.js";
import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { Binding } from "../../tree/binding.js";
import { Arity, ArrowForm, Type, Parameter } from "../../tree/type.js";
import { Storage, type Statement } from "../../tree/statement.js";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import { ClosureBuild } from "@core/operations/build";
import type { Program } from "@program/rows/program";
import { is, move, type borrow, type mut, type uint32 } from "@platform/core";
import { arrowPath, closureName } from "../../selection/names.js";
import { environmentName, walks } from "../../layout/environment.js";
import { invocationEffect } from "../adapters/plain.js";
import { Forms } from "../types/typing.js";
import { Address, type Expression, Captured, Initializer, FunctionValue, ObjectValue } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { pointer } from "../../layout/loan.js";
import { taken } from "../slots/operand.js";

export class Closures {
    private readonly local: Uint32Vector;
    private readonly frame: borrow<Frame, frame>;

    constructor(tree: mut<Tree>, frame: Frame, code: Verified, program: Program, statements: mut<IdList<Statement>>) {
        this.frame = frame;
        let local = zeros(code.body.operationCount());
        for (let i: uint32 = 0; i < local.count(); i += 1) {
            const id = new Id<OperationRow>(i);
            if (!code.reached(id)) {
                continue;
            }
            const row = code.body.row(id).operation;
            if (!is<ClosureBuild>(row) || row.captures.count === 0 || !frame.uses.stays.inside(program, id)) {
                continue;
            }
            if (frame.layout.environments.transferred(frame.uses.body, row.result.position)) {
                continue;
            }
            if (frame.layout.environments.typed(code.body.slot(row.result).type)) {
                continue;
            }
            const name = tree.bindings.add(new Binding(0, "capture", false, null));
            const environment = new Type(environmentName(row.body), null, null, null);
            statements.append(tree.addStatement(new Storage(new Parameter(name, environment), false)));
            local.replace(i, name.position + 1);
        }
        this.local = move(local);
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
        if (!job && form.typed && !form.bound && !form.once) {
            tree.usage.store(value.alias);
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
            const loan = (job || capturedJob) && pointer(program, slot.type, slot.content, frame.layout);
            let stored = input;
            if (loan) {
                const place = tree.dereference(input);
                stored = tree.expressions.add(new Address(place, slot.content.mutable(), true));
            }
            fields.append(tree.initializers.add(new Initializer(localField(i), stored)));
        }
        const name = environmentName(row.body);
        const run = tree.initializers.run(fields);
        const object = tree.expressions.add(new ObjectValue(name, run, false));
        const number = this.local.at(operation.position);
        const local = number === 0 ? null : new Id<Binding>(number - 1);
        return new Assign(
            frame.name(row.result),
            tree.expressions.add(
                new Captured(value, name, object, local, walks(program, frame.layout.releasing, row.body)),
            ),
        );
    }
}
