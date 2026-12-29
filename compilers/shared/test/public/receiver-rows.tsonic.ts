import { Id } from "../../src/base/identity/id.js";
import type { Body } from "../../src/core/bodies/body.js";
import { Call } from "../../src/core/operations/call.js";
import type { OperationRow } from "../../src/core/operations/operation.js";
import type { InstanceKey } from "../../src/core/storage/key.js";
import type { Slot } from "../../src/core/storage/slot.js";
import { type borrow, is, type uint32 } from "../../src/platform/core.js";
import { BodyList } from "../../src/program/rows/body-list.js";
import type { Program } from "../../src/program/rows/program.js";

// The source calls the same function twice. Each call has a mutable destination then a read source.
function sameInputs(body: Body, left: Call, right: Call): boolean {
    if (left.inputs.count !== 2 || right.inputs.count !== 2 || left.result !== null || right.result !== null) {
        return false;
    }
    const a = left.target;
    const b = right.target;
    if (!is<Id<InstanceKey>>(a) || !is<Id<InstanceKey>>(b) || !a.same(b)) {
        return false;
    }
    for (let i: uint32 = 0; i < 2; i += 1) {
        const x = body.taken(body.at(left.inputs, i));
        const y = body.taken(body.at(right.inputs, i));
        if (!is<Id<Slot>>(x) || !is<Id<Slot>>(y)) {
            return false;
        }
        const first = body.slot(x);
        const second = body.slot(y);
        if (!first.type.same(second.type) || !first.content.same(second.content)) {
            return false;
        }
        if (i === 0 ? !first.content.mutable() : !first.content.read()) {
            return false;
        }
    }
    return true;
}

export function equalCallRows(program: Program): boolean {
    const bodies = new BodyList(program);
    let pairs: uint32 = 0;
    for (let n: uint32 = 0; n < bodies.count; n += 1) {
        const body: borrow<Body> = bodies.code(program, n).body;
        let first: Call | null = null;
        for (let i: uint32 = 0; i < body.operationCount(); i += 1) {
            const op = body.row(new Id<OperationRow>(i)).operation;
            if (!is<Call>(op)) {
                continue;
            }
            if (first === null) {
                first = op;
            } else {
                if (!sameInputs(body, first, op)) {
                    return false;
                }
                pairs += 1;
                first = null;
            }
        }
        if (first !== null) {
            return false;
        }
    }
    return pairs === 1;
}
