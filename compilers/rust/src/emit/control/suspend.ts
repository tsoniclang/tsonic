import {
    frameError,
    frameValue,
    frameRequest,
    frameExhausted,
    Possible,
    type Start as Departure,
} from "@core/bodies/release";
import type { Selection } from "@program/targets/selection/selection";
import { wayCompleted, wayEnded, wayFailed } from "@core/bodies/edge";
import type { Block } from "../../tree/block.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Verified } from "@core/bodies/verified";
import { type OperationId } from "@core/operations/operation";
import { Call } from "@core/operations/call";
import { Advance, Await, Background, Produce, Start, Yield } from "@core/operations/control";
import type { InstanceKey } from "@core/storage/key";
import type { Slot } from "@core/storage/slot";
import { Error, is, move, type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { taken } from "../slots/operand.js";
import { Launch } from "../../tree/expression.js";
import {
    walkRound,
    immediateTask,
    Assign,
    PinnedFrame,
    Group,
    Delivery,
    Evaluate,
    Offer,
    Request,
    RequestExits,
    type Statement,
} from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Ending } from "../releases/ending.js";
import { starts } from "./control.js";

export function launch(
    tree: mut<Tree>,
    ending: Ending,
    program: Program,
    id: OperationId,
    statement: Statement,
): Statement {
    const row = ending.code.body.row(id);
    const op = row.operation;
    if (!is<Call>(op)) {
        return statement;
    }
    const selected: borrow<Selection> = ending.frame.layout.selection;
    const body = ending.frame.uses.body;
    const action = startCall(tree, ending, program, id, statement);
    if (!selected.index.retainsTask(body, id) || !is<Assign>(action)) {
        return action;
    }
    tree.usage.invoke("crate::tsonic_driver::retain");
    const retained = new Launch(action.value, 0, "retain", null);
    return new Assign(action.target, tree.expressions.add(retained));
}

function startCall(
    tree: mut<Tree>,
    ending: Ending,
    program: Program,
    id: OperationId,
    statement: Statement,
): Statement {
    const row = ending.code.body.row(id);
    const op = row.operation;
    if (!is<Call>(op)) {
        return statement;
    }
    const target = ending.frame.layout.selection.index.target(ending.frame.uses.body, id, op);
    if (!is<Id<InstanceKey>>(target)) {
        return statement;
    }
    const instance = program.instance(target);
    if (!instance.form.waits && !instance.form.yields) {
        return statement;
    }
    const result = op.result;
    const local: uint32 = result === null ? 0 : ending.frame.uses.localFrame(result.position);
    if (instance.form.yields && local === 0) {
        return statement;
    }
    if (!is<Assign>(statement)) {
        throw new Error("Missing frame destination");
    }
    const type = program.types.argument(instance.signature.result, 0);
    const release = ending.frame.layout.releasePolicy(type);
    if (local > 1) {
        // The immediate call and its only consumer occupy the same block.
        if (local === immediateTask && !tree.bindings.at(statement.target).manual) {
            tree.bindPattern(statement.target);
        }
        return new PinnedFrame(statement.target, statement.value, release, local);
    }
    const task = new Launch(statement.value, release, "start", null);
    return new Assign(statement.target, tree.expressions.add(task));
}

// These lists retain the exact starts for all waiting contexts. Only a
// synchronous producer request has no frame and uses direct edges.
export class Outcomes {
    readonly operation: OperationId;
    readonly pauses: IdList<Departure>;
    readonly failed: IdList<Departure>;
    readonly closed: IdList<Departure>;
    readonly completed: IdList<Departure>;
    readonly ended: IdList<Departure>;
    readonly ready: Id<Slot> | null;

    constructor(code: Verified, id: OperationId) {
        this.operation = id;
        const op = code.body.row(id).operation;
        const direct = is<Advance>(op) && is<Produce>(op.item) && !op.item.waits;
        this.pauses = direct ? new IdList<Departure>() : starts(code, id, null);
        let closed = new IdList<Departure>();
        let failed = direct ? starts(code, id, wayFailed) : new IdList<Departure>();
        let completed = direct ? starts(code, id, wayCompleted) : new IdList<Departure>();
        let ended = direct ? starts(code, id, wayEnded) : new IdList<Departure>();
        let ready: Id<Slot> | null = null;
        for (let i: uint32 = 0; i < this.pauses.count(); i += 1) {
            const frame = code.frame(this.pauses.at(i));
            const owner = frame.outstanding;
            if (is<Await>(op) && (owner === null || !is<Id<Slot>>(op.task) || !owner.same(op.task))) {
                throw new Error("Wrong await owner");
            }
            if (is<Advance>(op) && (owner === null || !owner.same(op.source))) {
                throw new Error("Wrong request owner");
            }
            if (is<Yield>(op)) {
                ready = frame.ready;
            }
            if (is<Possible>(code.answer(frame.close))) {
                closed.append(frame.close);
            }
            const deliveries = frame.deliveries;
            for (let j: uint32 = 0; j < deliveries.count; j += 1) {
                const edge = code.delivery(code.at(deliveries, j));
                if (!is<Possible>(code.answer(edge.start))) {
                    continue;
                }
                if (edge.kind.same(frameError)) {
                    failed.append(edge.start);
                } else if (edge.kind.same(frameExhausted)) {
                    ended.append(edge.start);
                } else if (edge.kind.same(frameValue) || edge.kind.same(frameRequest)) {
                    completed.append(edge.start);
                } else {
                    throw new Error("Wrong delivery");
                }
            }
        }
        this.closed = move(closed);
        this.completed = move(completed);
        this.failed = move(failed);
        this.ended = move(ended);
        this.ready = ready;
    }
}

export function wait(tree: mut<Tree>, ending: Ending, program: Program, id: OperationId): Statement {
    const code: borrow<Verified> = ending.code;
    const op = code.body.row(id).operation;
    const paths = new Outcomes(code, id);
    let out = new IdList<Statement>();
    ending.paths(tree, paths.pauses, false, out);
    const closed = ending.block(tree, paths.closed, !is<Start>(op));
    if (is<Await>(op)) {
        const value = taken(tree, ending.frame, program, op.task);
        if (value === null) {
            throw new Error("Missing task value");
        }
        const target = op.result;
        const failed = ending.block(tree, paths.failed, false);
        const task = op.task;
        const direct = is<Id<Slot>>(task) && ending.frame.uses.localFrame(task.position) === immediateTask;
        const row = new Delivery(value, target === null ? null : ending.frame.name(target), failed, closed, direct);
        out.append(tree.addStatement(row));
    } else if (is<Yield>(op)) {
        const value = taken(tree, ending.frame, program, op.value);
        const ready = paths.ready;
        if (value === null || ready === null) {
            throw new Error("Missing ready item");
        }
        // A synchronous request always claims its item before another close.
        const policy: uint32 = ending.frame.waits ? ending.frame.layout.releasePolicy(code.body.slot(ready).type) : 0;
        const offer = new Offer(value, policy, closed);
        if (ending.frame.layout.rounds.forwarding(ending.frame.uses.body, id)) {
            tree.forward(offer);
        }
        out.append(tree.addStatement(offer));
    } else if (is<Start>(op)) {
        out.append(tree.addStatement(new Offer(null, 0, closed)));
    } else {
        throw new Error("Expected a suspension");
    }
    if (is<Await>(op) && paths.completed.count() === 0) {
        ending.stop(tree, out);
    } else {
        ending.paths(tree, paths.completed, false, out);
    }
    return new Group(tree.block(out));
}

export function request(tree: mut<Tree>, ending: Ending, op: Advance, paths: Outcomes, exhausted: Block): Statement {
    const item = op.item;
    if (!is<Produce>(item)) {
        throw new Error("Expected a producer request");
    }
    let out = new IdList<Statement>();
    ending.paths(tree, paths.pauses, false, out);
    const failed = ending.block(tree, paths.failed, false);
    const closed = ending.block(tree, paths.closed, true);
    const exits = new RequestExits(exhausted, failed, closed);
    const mode = ending.frame.layout.rounds.mode(ending.frame.uses.body, paths.operation);
    const row = new Request(ending.frame.name(op.source), ending.frame.name(item.value), item.waits, exits, mode);
    if (mode !== 0) {
        tree.begin(row);
    }
    if (mode !== walkRound) {
        out.append(tree.addStatement(row));
    }
    ending.paths(tree, paths.completed, false, out);
    return new Group(tree.block(out));
}

export function detach(tree: mut<Tree>, ending: Ending, program: Program, id: OperationId): Statement | null {
    const row = ending.code.body.row(id);
    const op = row.operation;
    if (!is<Background>(op)) {
        return null;
    }
    const value = taken(tree, ending.frame, program, op.value);
    if (value === null) {
        return null;
    }
    return new Evaluate(tree.expressions.add(new Launch(value, 0, "detach", null)));
}
