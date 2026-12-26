import { Id } from "@base/identity/id";
import type { BodyRows } from "@core/bodies/body";
import type { OperationRow } from "@core/operations/operation";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { Verified } from "@core/bodies/verified";
import { Call } from "@core/operations/call";
import { Await } from "@core/operations/control";
import type { Block } from "@core/storage/block";
import type { InstanceKey } from "@core/storage/key";
import type { Slot } from "@core/storage/slot";
import { is, move, type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Frames } from "@program/targets/frames";
import { Variable, Wait } from "../../tree/expression.js";
import { Assign, Evaluate, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";

// Only an adjacent await can start a lazy Rust future without changing
// when the callee first runs. A stored task needs an eager runtime start.
export class Suspension {
    readonly inner: Uint32Vector;
    readonly body: uint32 | null;

    constructor(frames: Frames, body: uint32 | null, code: Verified) {
        const count: uint32 = body === null ? 0 : code.body.rows.operations.count();
        let inner = zeros(count);
        if (body !== null) {
            for (let i: uint32 = 0; i < count; i += 1) {
                if (frames.inside(body, new Id<OperationRow>(i))) inner.replace(i, 1);
            }
        }
        this.inner = move(inner);
        this.body = body;
    }

    accepts(program: Program, code: Verified, block: Block, index: uint32): boolean {
        const rows: borrow<BodyRows> = code.body.rows;
        const call = rows.operations.at(rows.operation(block, index)).operation;
        if (!is<Call>(call)) return true;
        const target = call.target;
        if (!is<Id<InstanceKey>>(target) || !program.rows.instances.at(target).form.waits || program.rows.instances.at(target).form.yields) return true;
        if (this.body === null || index + 1 >= block.count) return false;
        const next = rows.operation(block, index + 1);
        const wait = rows.operations.at(next).operation;
        const result = call.result;
        return code.reached(next) && result !== null && is<Await>(wait) && is<Id<Slot>>(wait.task) && result.same(wait.task);
    }

    wait(tree: mut<Tree>, frame: Frame, code: Verified, block: Block, index: uint32): Statement | null {
        const body = this.body;
        if (body === null || index === 0) return null;
        const rows: borrow<BodyRows> = code.body.rows;
        const previous = rows.operation(block, index - 1);
        const call = rows.operations.at(previous).operation;
        const wait = rows.operations.at(rows.operation(block, index)).operation;
        if (!is<Call>(call) || !is<Id<InstanceKey>>(call.target) || !is<Await>(wait)) return null;
        const slot = call.result;
        if (slot === null || !is<Id<Slot>>(wait.task) || !slot.same(wait.task)) return null;
        const value = tree.expressions.add(new Variable(frame.name(slot)));
        const result = tree.expressions.add(new Wait(value, this.inner.at(previous.position) === 0));
        const output = wait.result;
        return output === null ? new Evaluate(result) : new Assign(frame.name(output), result);
    }
}
