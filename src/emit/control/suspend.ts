import type { Instance } from "@core/bodies/function";
import { Id } from "@base/identity/id";
import type { BodyRows } from "@core/bodies/body";
import type { Operation, OperationRow } from "@core/operations/operation";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { Verified } from "@core/bodies/verified";
import { Call } from "@core/operations/call";
import { Await, Background } from "@core/operations/control";
import type { Block } from "@core/storage/block";
import type { InstanceKey } from "@core/storage/key";
import type { Slot } from "@core/storage/slot";
import { is, move, type owned, type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import { placeText } from "../frame/link.js";
import { taken } from "../slots/operand.js";
import { concat } from "../../platform/format.js";
import { Invoke, Launch, Method, Variable, Wait } from "../../tree/expression.js";
import { Assign, Evaluate, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";

// Only an adjacent await can start a lazy Rust future without changing
// when the callee first runs. A stored task needs an eager runtime start.
export class Suspension {
    readonly cursors: Uint32Vector;
    readonly futures: Uint32Vector;
    readonly inner: Uint32Vector;
    readonly releases: Uint32Vector;
    readonly body: uint32 | null;

    constructor(layout: Layout, body: uint32 | null, code: Verified, program: Program, cursors: owned<Uint32Vector>) {
        this.cursors = move(cursors);
        const allOperations = code.body.rows.operations.count();
        let futures = zeros(code.body.rows.slots.count());
        let inner = zeros(allOperations);
        let releases = zeros(allOperations);
        for (let i: uint32 = 0; i < allOperations; i += 1) {
            const id = new Id<OperationRow>(i);
            const op: borrow<Operation> = code.body.rows.operations.at(id).operation;
            if (!is<Call>(op) || !is<Id<InstanceKey>>(op.target)) continue;
            const target: borrow<Instance> = program.rows.instances.at(op.target);
            if (!target.form.waits || target.form.yields) continue;
            const result = op.result;
            if (result !== null && code.reached(id)) futures.replace(result.position, 1);
            const output = program.types.argument(target.signature.result, 0);
            releases.replace(i, layout.releasePolicy(output));
            if (body !== null) inner.replace(i, layout.frames.inside(body, id) ? 1 : 2);
        }
        this.releases = move(releases);
        this.futures = move(futures);
        this.inner = move(inner);
        this.body = body;
    }

    immediate(code: Verified, block: Block, index: uint32): boolean {
        if (this.body === null || index + 1 >= block.count) return false;
        const rows: borrow<BodyRows> = code.body.rows;
        const id = rows.operation(block, index);
        if (this.inner.at(id.position) === 0) return false;
        const call = rows.operations.at(id).operation;
        if (!is<Call>(call) || !is<Id<InstanceKey>>(call.target)) return false;
        const next = rows.operation(block, index + 1);
        const wait = rows.operations.at(next).operation;
        const result = call.result;
        return code.reached(next) && result !== null && is<Await>(wait) && is<Id<Slot>>(wait.task) && result.same(wait.task);
    }

    launch(tree: mut<Tree>, program: Program, code: Verified, index: uint32, statement: Statement): Statement | null {
        const row: borrow<OperationRow> = code.body.rows.operations.at(new Id<OperationRow>(index));
        const op = row.operation;
        if (!is<Call>(op) || !is<Id<InstanceKey>>(op.target)) return statement;
        const form = program.rows.instances.at(op.target).form;
        if (form.yields && op.result !== null && this.cursors.at(op.result.position) !== 0) {
            if (!is<Assign>(statement)) return null;
            const call = tree.expressions.at(statement.value);
            if (!is<Invoke>(call)) return null;
            const direct = new Invoke(call.module, concat(call.name, "_cursor"), call.inputs, false, call.contract);
            return new Assign(statement.target, tree.expressions.add(direct));
        }
        if (!form.waits || form.yields) return statement;
        if (!is<Assign>(statement)) return null;
        const launch = new Launch(statement.value, placeText(program, row.origin), this.releases.at(index), false);
        return new Assign(statement.target, tree.expressions.add(launch));
    }

    wait(tree: mut<Tree>, frame: Frame, code: Verified, block: Block, index: uint32): Statement | null {
        if (this.body === null) return null;
        const rows: borrow<BodyRows> = code.body.rows;
        const wait = rows.operations.at(rows.operation(block, index)).operation;
        if (!is<Await>(wait) || !is<Id<Slot>>(wait.task)) return null;
        const name = frame.name(wait.task);
        let value = tree.expressions.add(new Variable(name));
        let boxed = false;
        if (index !== 0 && this.immediate(code, block, index - 1)) {
            if (tree.bindings.at(name).manual) return null;
            boxed = this.inner.at(rows.operation(block, index - 1).position) === 2;
        } else {
            if (tree.bindings.at(name).manual) value = tree.verified(new Method(value, "read"));
            value = tree.expressions.add(new Method(value, "wait"));
        }
        const result = tree.expressions.add(new Wait(value, boxed));
        const output = wait.result;
        return output === null ? new Evaluate(result) : new Assign(frame.name(output), result);
    }
}

export function detach(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, index: uint32): Statement | null {
    const row: borrow<OperationRow> = code.body.rows.operations.at(new Id<OperationRow>(index));
    const op = row.operation;
    if (!is<Background>(op)) return null;
    const value = taken(tree, frame, program, op.value);
    if (value === null) return null;
    return new Evaluate(tree.expressions.add(new Launch(value, placeText(program, row.origin), 0, true)));
}
