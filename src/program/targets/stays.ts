import { Graph } from "../../base/order/graph.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body, BodyRows } from "../../core/bodies/body.js";
import { Widen } from "../../core/operations/build.js";
import { Call, SlotTarget, ValueTarget } from "../../core/operations/call.js";
import { Advance, Await, Loop } from "../../core/operations/control.js";
import { wholeSlot } from "../../core/bodies/fillers.js";
import { Inputs, resultOf } from "../../core/bodies/inputs.js";
import type { Operation, OperationId, OperationRow } from "../../core/operations/operation.js";
import type { PlaceId, Taken } from "../../core/storage/place.js";
import { isResult, type Slot, type SlotId } from "../../core/storage/slot.js";
import { Borrow, Copy, Move, Write } from "../../core/operations/transfer.js";
import { type borrow, is, move, type mut, type uint32 } from "../../platform/core.js";
import { Outline } from "../rows/outline.js";

// Whether what an operation makes stays in the function that makes it: the environment of an arrow, the object of an interface
// value, a task, a sequence. Where that is not known, it leaves.
export class Stays {
    private readonly rows: borrow<BodyRows, body>;
    private readonly outline: Outline;
    // From a slot to the slots that get its whole value.
    private moves: Graph;
    // From a slot to the slots from which its value comes, or that its loan for change refers to.
    private sources: Graph;
    // One for a slot whose value can go somewhere else.
    private leaving: Uint32Vector;

    constructor(body: Body) {
        const count = body.rows.slots.count();
        this.rows = body.rows;
        this.outline = new Outline(body);
        this.moves = new Graph(count);
        this.sources = new Graph(count);
        this.leaving = zeros(count);
        for (let position: uint32 = 0; position < count; position += 1) {
            if (isResult(body.rows.slots.at(new Id<Slot>(position)))) this.leaving.replace(position, 1);
        }
        let inputs = new Inputs();
        const allOperations = body.rows.operations.count();
        for (let position: uint32 = 0; position < allOperations; position += 1) {
            this.read(inputs, body.rows.operations.at(new Id<OperationRow>(position)).operation);
        }
        this.sources.spread(this.leaving);
    }

    // Whether one place in the storage of the function is enough for what the operation makes: it does not outlive the function,
    // and there is no second one of the same operation at the same time.
    inside(operation: OperationId): boolean {
        const made = resultOf(this.rows.operations.at(operation).operation);
        if (made === null || this.leaving.at(made.position) !== 0) return false;
        const loop = this.loop(this.outline.spot(operation).block);
        if (loop === null) return true;
        // A slot outside of the loop still has the value of the last round.
        const holders = this.holders(made);
        for (let position: uint32 = 0; position < holders.count(); position += 1) {
            const block = this.outline.scope(this.rows.slots.at(holders.at(position)).scope);
            if (!this.within(block, loop)) return false;
        }
        return true;
    }

    // The slot and all others that its whole value can go to.
    holders(slot: SlotId): IdList<Slot> {
        let known = zeros(this.rows.slots.count());
        let found = new IdList<Slot>();
        known.replace(slot.position, 1);
        found.append(slot);
        for (let position: uint32 = 0; position < found.count(); position += 1) {
            const from = found.at(position).position;
            for (let edge = this.moves.first(from); edge !== 0; edge = this.moves.next(edge)) {
                const to = this.moves.target(edge);
                if (known.at(to) !== 0) continue;
                known.replace(to, 1);
                found.append(new Id<Slot>(to));
            }
        }
        return move(found);
    }

    // The innermost loop around the block.
    private loop(start: uint32): OperationId | null {
        let block = start;
        while (block !== 0) {
            const around = new Id<OperationRow>(this.outline.owner(block) - 1);
            if (is<Loop>(this.rows.operations.at(around).operation)) return around;
            block = this.outline.spot(around).block;
        }
        return null;
    }

    private within(start: uint32, loop: OperationId): boolean {
        let block = start;
        while (block !== 0) {
            const around = new Id<OperationRow>(this.outline.owner(block) - 1);
            if (around.same(loop)) return true;
            block = this.outline.spot(around).block;
        }
        return false;
    }

    private move(this: mut<Stays>, from: Taken, to: SlotId | null): void {
        if (!is<Id<Slot>>(from)) return;
        if (to === null) {
            this.leaving.replace(from.position, 1);
            return;
        }
        this.moves.connect(from.position, to.position);
        this.sources.connect(to.position, from.position);
    }

    // The slot at which the place begins loses its value, or a part of it.
    private lose(this: mut<Stays>, place: PlaceId): void {
        const root = this.rows.places.at(place).root;
        if (is<Id<Slot>>(root)) this.leaving.replace(root.position, 1);
    }

    private read(this: mut<Stays>, inputs: mut<Inputs>, operation: Operation): void {
        if (is<Write>(operation)) {
            const whole = wholeSlot(this.rows, operation.place);
            this.move(operation.value, whole);
        } else if (is<Widen>(operation)) this.move(operation.value, operation.result);
        else if (is<Copy>(operation)) this.lose(operation.place);
        else if (is<Move>(operation)) {
            const whole = wholeSlot(this.rows, operation.place);
            if (whole === null) this.lose(operation.place);
            else this.move(whole, operation.result);
        } else if (is<Borrow>(operation)) {
            const root = this.rows.places.at(operation.place).root;
            if (operation.access.mutable() && is<Id<Slot>>(root)) this.sources.connect(operation.result.position, root.position);
        } else if (!is<Await | Advance>(operation)) this.taken(inputs, operation);
    }

    // What is called stays where it is: a function value, and the object behind an interface.
    private taken(this: mut<Stays>, inputs: mut<Inputs>, operation: Operation): void {
        let called: Taken | null = null;
        if (is<Call>(operation)) {
            const target = operation.target;
            if (is<ValueTarget>(target)) called = target.callee;
            else if (is<SlotTarget>(target)) called = this.rows.taken.at(this.rows.pool.at(operation.inputs, 0));
        }
        inputs.read(this.rows, operation);
        for (let position: uint32 = 0; position < inputs.count(); position += 1) {
            const input = inputs.at(position);
            if (!input.taken || (is<Id<Slot>>(called) && input.slot.same(called))) continue;
            this.leaving.replace(input.slot.position, 1);
        }
    }
}
