import { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { Fillers } from "@core/bodies/fillers";
import { Call } from "@core/operations/call";
import { Advance, Await, Produce } from "@core/operations/control";
import type { InstanceKey } from "@core/storage/key";
import type { Slot } from "@core/storage/slot";
import { is, move, type uint32 } from "@platform/core";
import type { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import { frameBody, type Frames, makerOf } from "@program/targets/control/frames";

// The only possible suspension of a Task is a pending request or wait.
// Propagate that possibility backwards along contained, direct waits.
// A containment cycle already has an excluded edge in Frames.
export function pendingBodies(program: Program, bodies: BodyList, frames: Frames): Uint32Vector {
    let callers = new Graph(bodies.count);
    let pending = zeros(bodies.count);
    for (let body: uint32 = 0; body < bodies.count; body += 1) {
        const form = bodies.form(program, body);
        if (!form.waits || form.yields) {
            pending.replace(body, 1);
            continue;
        }
        const code = bodies.code(program, body);
        const fillers = new Fillers(code.body);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const op = code.body.row(id).operation;
            if (is<Advance>(op) && is<Produce>(op.item) && op.item.waits) {
                pending.replace(body, 1);
                break;
            }
            if (!is<Await>(op)) continue;
            const task = op.task;
            const maker = is<Id<Slot>>(task) ? makerOf(code.body, fillers, task) : null;
            if (maker !== null && frames.inside(body, maker)) {
                const call = code.body.row(maker).operation;
                if (is<Call>(call) && is<Id<InstanceKey>>(call.target)) {
                    const child = frameBody(program, bodies, call);
                    if (child !== null) {
                        callers.connect(child, body);
                        continue;
                    }
                }
            }
            pending.replace(body, 1);
            break;
        }
    }
    callers.spread(pending);
    return move(pending);
}
