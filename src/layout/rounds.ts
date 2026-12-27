import type { IdList } from "@base/identity/list";
import { Stays } from "@program/targets/control/stays";
import { Id } from "@base/identity/id";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Verified } from "@core/bodies/verified";
import { Call } from "@core/operations/call";
import { Advance, Leave, Loop, Produce, BreakExit, ContinueExit, Yield } from "@core/operations/control";
import { type OperationId, type OperationRow } from "@core/operations/operation";
import type { InstanceKey } from "@core/storage/key";
import type { Slot } from "@core/storage/slot";
import { is, move, type uint32 } from "@platform/core";
import { Outline } from "@program/rows/outline";
import type { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import type { Frames } from "@program/targets/control/frames";

// Every transfer must have room for the same inferred type. A tagged
// holder requires the erased sequence or task named by its variant.
export function uniform(code: Verified, result: Id<Slot>, holders: IdList<Slot>): boolean {
    const type = code.body.slot(result).type;
    for (let i: uint32 = 0; i < holders.count(); i += 1) {
        if (!code.body.slot(holders.at(i)).type.same(type)) return false;
    }
    return true;
}

// Rust's FnMut cannot transfer control to a surrounding label. A round
// requiring that control stays in the caller with a pinned producer.
function callable(code: Verified, loop: OperationId, request: OperationId, outline: Outline): boolean {
    const row = code.body.row(loop).operation;
    if (!is<Loop>(row)) return false;
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        if (id.same(request) || !outline.contains(loop, id)) continue;
        const op = code.body.row(id).operation;
        if (is<Yield | Advance>(op) || code.fails(id)) return false;
        if (is<Leave>(op)) {
            const exit = op.exit;
            if (is<BreakExit>(exit)) {
                if (!exit.loop.same(row.mark)) return false;
            } else if (is<ContinueExit>(exit)) {
                if (!exit.loop.same(row.mark)) return false;
            } else return false;
        }
    }
    return true;
}

// One index for the calling convention chosen at each marked call.
// Only shared names the traversal and its request.
export class Rounds {
    private readonly starts: Uint32Vector;
    private readonly sources: Uint32Vector;
    private readonly producers: Uint32Vector;

    constructor(program: Program, bodies: BodyList, frames: Frames) {
        let starts = zeros(bodies.count);
        let sources = new Uint32Vector(0xffff_ffff);
        let producers = zeros(bodies.count);
        for (let body: uint32 = 0; body < bodies.count; body += 1) {
            const code = bodies.code(program, body);
            const start = sources.count();

            for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
                const op = code.body.row(id).operation;
                if (!is<Call>(op)) continue;
                const target = op.target;
                if (!is<Id<InstanceKey>>(target)) continue;
                const loop = frames.traversal(body, id);
                if (loop === null) continue;
                const result = op.result;
                if (result === null) continue;
                const stays = new Stays(code);
                if (!uniform(code, result, stays.holders(result))) continue;
                const step = code.request(loop);
                if (step === null || !callable(code, loop, step, new Outline(code.body))) continue;
                const advance = code.body.row(step).operation;
                if (!is<Advance>(advance) || !is<Produce>(advance.item)) continue;
                if (start === sources.count()) {
                    const allOperations = code.body.operationCount();
                    sources.extend(start + allOperations);
                    starts.replace(body, start + 1);
                }
                const source = advance.source.position + 1;
                sources.replace(start + id.position, source);
                sources.replace(start + loop.position, source);
                sources.replace(start + step.position, source);
                producers.replace(bodies.instance(target), 1);
            }
        }
        this.starts = move(starts);
        this.sources = move(sources);
        this.producers = move(producers);
    }

    producer(body: uint32): boolean { return this.producers.at(body) !== 0; }

    source(body: uint32, id: OperationId): uint32 {
        const start = this.starts.at(body);
        return start === 0 ? 0 : this.sources.at(start - 1 + id.position);
    }

    locals(body: uint32, code: Verified): Uint32Vector {
        if (this.starts.at(body) === 0) return zeros(0);
        let slots = zeros(code.body.slotCount());
        const outline = new Outline(code.body);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const source = this.source(body, id);
            if (source === 0 || !is<Loop>(code.body.row(id).operation)) continue;
            const step = code.request(id);
            if (step === null) continue;
            const op = code.body.row(step).operation;
            if (!is<Advance>(op) || !is<Produce>(op.item)) continue;

            slots.replace(op.item.value.position, source);
            for (let n: uint32 = 0; n < code.body.slotCount(); n += 1) {
                const slot = code.body.slot(new Id<Slot>(n));
                const owner = outline.owner(outline.scope(slot.scope));
                if (owner === 0) continue;
                const at = new Id<OperationRow>(owner - 1);
                if (at.same(id) || outline.contains(id, at)) slots.replace(n, source);
            }
        }
        return move(slots);
    }
}
