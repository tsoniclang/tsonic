import type { IdList } from "@base/identity/list";
import { Stays } from "@program/targets/control/stays";
import { Id } from "@base/identity/id";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Verified } from "@core/bodies/verified";
import { Call } from "@core/operations/call";
import { Advance, Loop, Produce } from "@core/operations/control";
import { type OperationId, type OperationRow } from "@core/operations/operation";
import type { InstanceKey } from "@core/storage/key";
import type { Slot } from "@core/storage/slot";
import { is, move, type uint32 } from "@platform/core";
import type { Outline } from "@program/rows/outline";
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
                if (step === null) continue;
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

    consumer(body: uint32): boolean { return this.starts.at(body) !== 0; }

    producer(body: uint32): boolean { return this.producers.at(body) !== 0; }

    source(body: uint32, id: OperationId): uint32 {
        const start = this.starts.at(body);
        return start === 0 ? 0 : this.sources.at(start - 1 + id.position);
    }

    locals(body: uint32, code: Verified, outline: Outline): Uint32Vector {
        if (this.starts.at(body) === 0) return zeros(0);
        let slots = zeros(code.body.slotCount());
        // Bind in the innermost callback. A nested traversal still owns
        // its source in the outer one. The item itself arrives as a parameter.
        for (let n: uint32 = 0; n < code.body.slotCount(); n += 1) {
            const slot = code.body.slot(new Id<Slot>(n));
            let block = outline.scope(slot.scope);
            while (block !== 0) {
                const id = new Id<OperationRow>(outline.owner(block) - 1);
                const source = this.source(body, id);
                if (source !== 0 && is<Loop>(code.body.row(id).operation)) {
                    slots.replace(n, source);
                    break;
                }
                block = outline.spot(id).block;
            }
        }
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const source = this.source(body, id);
            if (source === 0) continue;
            const op = code.body.row(id).operation;
            if (is<Advance>(op) && is<Produce>(op.item)) slots.replace(op.item.value.position, source);
        }
        return move(slots);
    }
}
