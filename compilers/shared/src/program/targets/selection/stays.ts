import { Graph } from "../../../base/order/graph.js";
import { Id } from "../../../base/identity/id.js";
import { IdList } from "../../../base/identity/list.js";
import { type Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import type { Body } from "../../../core/bodies/body.js";
import { useTake, useChange, type Verified } from "../../../core/bodies/verified.js";
import { ClosureBuild, InterfaceBuild, Widen } from "../../../core/operations/build.js";
import { Call, SlotTarget, ValueTarget } from "../../../core/operations/call.js";
import { Advance, Await, Loop } from "../../../core/operations/control.js";
import { wholeSlot } from "../../../core/bodies/fillers.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import { Place, type PlaceId, type Taken } from "../../../core/storage/place.js";
import { isResult, Slot, type SlotId } from "../../../core/storage/slot.js";
import { Borrow, Copy, Move, Write } from "../../../core/operations/transfer.js";
import { type borrow, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { produces } from "../../../types/domains/domains.js";
import { Outline } from "../../rows/outline.js";
import type { Program } from "../../rows/program.js";

// One slot can hold a local environment or object if no transfer lets
// it escape and no older occurrence survives the next iteration.
export class Stays {
    private readonly verified: borrow<Verified, code>;
    readonly outline: Outline;
    private moves: Graph;
    private sources: Graph;
    private leaving: Uint32Vector;

    constructor(code: Verified) {
        const count = code.body.slotCount();
        this.verified = code;
        this.outline = new Outline(code.body);
        this.moves = new Graph(count);
        this.sources = new Graph(count);
        this.leaving = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            if (isResult(code.body.slot(new Id<Slot>(i)))) {
                this.leaving.replace(i, 1);
            }
        }
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            this.read(id);
        }
        this.sources.spread(this.leaving);
    }

    body(): borrow<Body, this> {
        return this.verified.body;
    }

    inside(program: Program, operation: OperationId): boolean {
        if (!this.verified.reached(operation)) {
            return false;
        }
        const body: borrow<Body> = this.verified.body;
        const op = body.row(operation).operation;
        let made: SlotId | null = null;
        if (is<ClosureBuild>(op)) {
            made = op.result;
        }
        if (is<InterfaceBuild>(op) && op.access.owned()) {
            made = op.result;
        }
        if (is<Call>(op)) {
            const result = op.result;
            if (result !== null && produces(program.types.kind(body.slot(result).type))) {
                made = result;
            }
        }
        if (made === null || this.leaving.at(made.position) !== 0) {
            return false;
        }
        const loop = this.loop(this.outline.spot(operation).block);
        if (loop === null) {
            return true;
        }
        const holders = this.holders(made);
        for (let i: uint32 = 0; i < holders.count(); i += 1) {
            const block = this.outline.scope(body.slot(holders.at(i)).scope);
            if (!this.within(block, loop)) {
                return false;
            }
        }
        return true;
    }

    holders(slot: SlotId): IdList<Slot> {
        let known = zeros(this.verified.body.slotCount());
        let found = new IdList<Slot>();
        known.replace(slot.position, 1);
        found.append(slot);
        for (let i: uint32 = 0; i < found.count(); i += 1) {
            const from = found.at(i).position;
            for (let edge = this.moves.first(from); edge !== 0; edge = this.moves.next(edge)) {
                const to = this.moves.target(edge);
                if (known.at(to) !== 0) {
                    continue;
                }
                known.replace(to, 1);
                found.append(new Id<Slot>(to));
            }
        }
        return move(found);
    }

    private loop(start: uint32): OperationId | null {
        let block = start;
        while (block !== 0) {
            const around = new Id<OperationRow>(this.outline.owner(block) - 1);
            if (is<Loop>(this.verified.body.row(around).operation)) {
                return around;
            }
            block = this.outline.spot(around).block;
        }
        return null;
    }

    private within(start: uint32, loop: OperationId): boolean {
        let block = start;
        while (block !== 0) {
            const around = new Id<OperationRow>(this.outline.owner(block) - 1);
            if (around.same(loop)) {
                return true;
            }
            block = this.outline.spot(around).block;
        }
        return false;
    }

    private transfer(this: mut<Stays>, from: Taken, to: SlotId | null): void {
        if (!is<Id<Slot>>(from)) {
            return;
        }
        if (to === null) {
            this.leaving.replace(from.position, 1);
        } else {
            this.moves.connect(from.position, to.position);
            this.sources.connect(to.position, from.position);
        }
    }

    private lose(this: mut<Stays>, place: PlaceId): void {
        const root = this.verified.body.place(place).root;
        if (is<Id<Slot>>(root)) {
            this.leaving.replace(root.position, 1);
        }
    }

    private read(this: mut<Stays>, id: OperationId): void {
        const op = this.verified.body.row(id).operation;
        if (is<Write>(op)) {
            const to = wholeSlot(this.verified.body, op.place);
            this.transfer(op.value, to);
        } else if (is<Widen>(op)) {
            this.transfer(op.value, op.result);
        } else if (is<Copy>(op)) {
            this.lose(op.place);
        } else if (is<Move>(op)) {
            const from = wholeSlot(this.verified.body, op.place);
            if (from === null) {
                this.lose(op.place);
            } else {
                this.transfer(from, op.result);
            }
        } else if (is<Borrow>(op)) {
            const root = this.verified.body.place(op.place).root;
            if (op.access.mutable() && is<Id<Slot>>(root)) {
                this.sources.connect(op.result.position, root.position);
            }
        } else if (!is<Await | Advance>(op)) {
            this.escapes(id);
        }
    }

    private escapes(this: mut<Stays>, id: OperationId): void {
        const op = this.verified.body.row(id).operation;
        let called: Taken | null = null;
        if (is<Call>(op)) {
            const target = op.target;
            if (is<ValueTarget>(target)) {
                called = target.callee;
            } else if (is<SlotTarget>(target)) {
                called = this.verified.body.taken(this.verified.body.at(op.inputs, 0));
            }
        }
        const uses = this.verified.uses(id);
        for (let i: uint32 = 0; i < uses.count; i += 1) {
            const use = this.verified.use(this.verified.at(uses, i));
            if (!use.action.same(useTake) && !use.action.same(useChange)) {
                continue;
            }
            const subject = use.subject;
            if (is<Id<Place>>(subject)) {
                this.lose(subject);
            } else if (is<Id<Slot>>(subject) && (!is<Id<Slot>>(called) || !called.same(subject))) {
                this.leaving.replace(subject.position, 1);
            }
        }
    }
}
