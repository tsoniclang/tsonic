import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Verified, frameError, frameValue } from "@core/bodies/verified";
import { Possible, type Start } from "@core/bodies/ways";
import { type OperationId } from "@core/operations/operation";
import { Call } from "@core/operations/call";
import { Await, Background } from "@core/operations/control";
import type { InstanceKey } from "@core/storage/key";
import type { Slot } from "@core/storage/slot";
import { Error, is, type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { placeText } from "../frame/link.js";
import { taken } from "../slots/operand.js";
import { Launch } from "../../tree/expression.js";
import { Assign, Group, Delivery, Evaluate, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Ending } from "../releases/ending.js";
import { starts } from "./control.js";

export function launch(tree: mut<Tree>, ending: Ending, program: Program, id: OperationId, statement: Statement): Statement {
    const row = ending.code.body.row(id);
    const op = row.operation;
    if (!is<Call>(op) || !is<Id<InstanceKey>>(op.target)) return statement;
    const instance = program.instance(op.target);
    if (!instance.form.waits || instance.form.yields) return statement;
    if (!is<Assign>(statement)) throw new Error("Missing task destination");
    const type = program.types.argument(instance.signature.result, 0);
    const release = ending.frame.layout.releasePolicy(type);
    const task = new Launch(statement.value, placeText(program, row.origin), release, false, null);
    return new Assign(statement.target, tree.expressions.add(task));
}

export function wait(tree: mut<Tree>, ending: Ending, program: Program, id: OperationId): Statement {
    const code: borrow<Verified> = ending.code;
    const op = code.body.row(id).operation;
    if (!is<Await>(op) || !is<Id<Slot>>(op.task)) throw new Error("Missing await owner");
    const value = taken(tree, ending.frame, program, op.task);
    if (value === null) throw new Error("Missing task value");
    let failed = new IdList<Start>();
    let closed = new IdList<Start>();
    let completed = new IdList<Start>();
    const pauses = starts(code, id, null);
    for (let i: uint32 = 0; i < pauses.count(); i += 1) {
        const frame = code.frame(pauses.at(i));
        const owner = frame.outstanding;
        if (owner === null || !owner.same(op.task)) throw new Error("Wrong wait frame");
        if (is<Possible>(code.answer(frame.close))) closed.append(frame.close);
        const deliveries = frame.deliveries;
        for (let j: uint32 = 0; j < deliveries.count; j += 1) {
            const edge = code.delivery(code.at(deliveries, j));
            if (!is<Possible>(code.answer(edge.start))) continue;
            if (edge.kind.same(frameError)) failed.append(edge.start);
            else if (edge.kind.same(frameValue)) completed.append(edge.start);
            else throw new Error("Wrong task delivery");
        }
    }
    const target = op.result;
    const row = new Delivery(value, target === null ? null : ending.frame.name(target),
        ending.block(tree, failed, false), ending.block(tree, closed, true));
    let out = new IdList<Statement>();
    out.append(tree.addStatement(row));
    ending.paths(tree, completed, false, out);
    return new Group(tree.block(out));
}

export function detach(tree: mut<Tree>, ending: Ending, program: Program, id: OperationId): Statement | null {
    const row = ending.code.body.row(id);
    const op = row.operation;
    if (!is<Background>(op)) return null;
    const value = taken(tree, ending.frame, program, op.value);
    if (value === null) return null;
    return new Evaluate(tree.expressions.add(new Launch(value, placeText(program, row.origin), 0, true, null)));
}
