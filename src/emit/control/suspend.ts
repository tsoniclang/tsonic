import { Id } from "@base/identity/id";
import type { BodyRows } from "@core/bodies/body";
import type { OperationRow } from "@core/operations/operation";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { Verified } from "@core/bodies/verified";
import { Call } from "@core/operations/call";
import { Await, Background } from "@core/operations/control";
import type { Block } from "@core/storage/block";
import type { InstanceKey } from "@core/storage/key";
import type { Slot } from "@core/storage/slot";
import { is, move, type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import { placeText } from "../frame/link.js";
import { taken } from "../slots/operand.js";
import { Launch, Method, Variable, Wait } from "../../tree/expression.js";
import { Assign, Evaluate, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";

// Only an adjacent await can start a lazy Rust future without changing
// when the callee first runs. A stored task needs an eager runtime start.
export class Suspension {
    readonly inner: Uint32Vector;
    readonly releases: Uint32Vector;
    readonly body: uint32 | null;

    constructor(layout: Layout, body: uint32 | null, code: Verified, program: Program) {
        const count = code.body.rows.operations.count();
        let inner = zeros(count);
        let releases = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            const id = new Id<OperationRow>(i);
            const op = code.body.rows.operations.at(id).operation;
            if (!is<Call>(op) || !is<Id<InstanceKey>>(op.target)) continue;
            const target = program.rows.instances.at(op.target);
            if (!target.form.waits || target.form.yields) continue;
            const output = program.types.argument(target.signature.result, 0);
            if (layout.releasing.has(output)) releases.replace(i, layout.releasing.throws(output) ? 2 : 1);
            if (body !== null) inner.replace(i, layout.frames.inside(body, id) ? 1 : 2);
        }
        this.releases = move(releases);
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
        const row = code.body.rows.operations.at(new Id<OperationRow>(index));
        const op = row.operation;
        if (!is<Call>(op) || !is<Id<InstanceKey>>(op.target)) return statement;
        const form = program.rows.instances.at(op.target).form;
        if (!form.waits || form.yields) return statement;
        if (program.main === null || !is<Assign>(statement) || this.releases.at(index) === 2) return null;
        const launch = new Launch(statement.value, placeText(program, row.origin), this.releases.at(index) === 1, false);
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
            if (tree.bindings.at(name).manual) value = tree.expressions.add(new Method(value, "read"));
            value = tree.expressions.add(new Method(value, "wait"));
        }
        const result = tree.expressions.add(new Wait(value, boxed));
        const output = wait.result;
        return output === null ? new Evaluate(result) : new Assign(frame.name(output), result);
    }
}

export function detach(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, index: uint32): Statement | null {
    const row = code.body.rows.operations.at(new Id<OperationRow>(index));
    const op = row.operation;
    if (!is<Background>(op) || program.main === null) return null;
    const value = taken(tree, frame, program, op.value);
    if (value === null) return null;
    return new Evaluate(tree.expressions.add(new Launch(value, placeText(program, row.origin), false, true)));
}
