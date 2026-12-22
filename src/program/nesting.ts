import { Id } from "../base/id.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Block } from "../core/block.js";
import type { BodyRows } from "../core/body.js";
import { Call } from "../core/call.js";
import { Await, Choose, Loop, Protect, Scope, Yield } from "../core/control.js";
import type { Operation, OperationId, OperationRow } from "../core/operation.js";
import type { PlaceId } from "../core/place.js";
import { ByArm, type Continuation, type LivePlace, Release, type ReleaseStep } from "../core/release.js";
import { type Slot, type SlotId, SlotUse, temporarySlot } from "../core/slot.js";
import { Borrow, Write } from "../core/transfer.js";
import type { Facts, Verified } from "../core/verified.js";
import { type borrow, is, move, type mut, type uint32 } from "../platform/core.js";
import { mutablePassing } from "../types/type-rows.js";
import { Inputs, resultOf } from "./inputs.js";

// One number for each slot of a body.
class SlotNumbers {
    private values: Uint32Vector;

    constructor(count: uint32) {
        this.values = new Uint32Vector(count);
        for (let position: uint32 = 0; position < count; position += 1) this.values.append(0);
    }

    at(slot: SlotId): uint32 { return this.values.at(slot.position); }
    set(this: mut<SlotNumbers>, slot: SlotId, value: uint32): void { this.values.replace(slot.position, value); }
    add(this: mut<SlotNumbers>, slot: SlotId): void { 
        const value = this.at(slot) + 1;
        this.set(slot, value);
    }
}

// How often each slot is written and read, and which slots something outside the operations refers to.
class SlotAccess {
    writes: SlotNumbers;
    reads: SlotNumbers;
    // A release, a suspension or a finalizer needs the slot.
    kept: SlotNumbers;
    // Someone else can hold a loan that changes it.
    lent: SlotNumbers;

    constructor(count: uint32) {
        this.writes = new SlotNumbers(count);
        this.reads = new SlotNumbers(count);
        this.kept = new SlotNumbers(count);
        this.lent = new SlotNumbers(count);
    }

    private keep(this: mut<SlotAccess>, body: BodyRows, place: PlaceId): void {
        const root = body.places.at(place).root;
        if (is<Id<Slot>>(root)) this.kept.set(root, 1);
    }

    operations(this: mut<SlotAccess>, body: BodyRows): void {
        let inputs = new Inputs();
        for (let row: uint32 = 0; row < body.operations.count(); row += 1) {
            const operation = body.operations.at(new Id<OperationRow>(row)).operation;
            inputs.read(body, operation);
            for (let position: uint32 = 0; position < inputs.count(); position += 1) this.reads.add(inputs.at(position).slot);
            const result = resultOf(operation);
            if (result !== null) this.writes.add(result);
            if (is<Write>(operation)) {
                const place = body.places.at(operation.place);
                const root = place.root;
                if (is<Id<Slot>>(root) && place.steps.count === 0) this.writes.add(root);
            } else if (is<Borrow>(operation) && operation.access.same(mutablePassing)) {
                const root = body.places.at(operation.place).root;
                if (is<Id<Slot>>(root)) this.lent.set(root, 1);
            }
        }
    }

    facts(this: mut<SlotAccess>, body: BodyRows, facts: Facts): void {
        for (let row: uint32 = 0; row < facts.releases.count(); row += 1) {
            const step = facts.releases.at(new Id<ReleaseStep>(row));
            if (!is<Release>(step) || step.plain) continue;
            this.keep(body, step.place);
            const when = step.when;
            if (is<ByArm>(when)) this.keep(body, when.place);
        }
        for (let row: uint32 = 0; row < facts.live.count(); row += 1) this.keep(body, facts.live.at(new Id<LivePlace>(row)).place);
        for (let row: uint32 = 0; row < facts.continuations.count(); row += 1) {
            const value = facts.continuations.at(new Id<Continuation>(row)).value;
            if (value !== null) this.kept.set(value, 1);
        }
    }
}

// Counts operations in execution order. An operation with blocks counts once before them and once after them.
class NestingWalk {
    private access: SlotAccess;
    private inputs: Inputs;
    private time: uint32;
    // The last operation that can run code with loans of this body.
    private outside: uint32;
    private changed: SlotNumbers;
    // The expression that ends in a temporary: when its first operation starts, and when its last one is over.
    private starts: SlotNumbers;
    private ends: SlotNumbers;
    nested: SlotNumbers;

    constructor(code: Verified) {
        const count = code.body.rows.slots.count();
        this.access = new SlotAccess(count);
        this.access.operations(code.body.rows);
        this.access.facts(code.body.rows, code.facts);
        this.inputs = new Inputs();
        this.time = 1;
        this.outside = 0;
        this.changed = new SlotNumbers(count);
        this.starts = new SlotNumbers(count);
        this.ends = new SlotNumbers(count);
        this.nested = new SlotNumbers(count);
    }

    private lastChange(slot: SlotId): uint32 {
        const written = this.changed.at(slot);
        return this.access.lent.at(slot) !== 0 && this.outside > written ? this.outside : written;
    }

    private candidate(body: BodyRows, slot: SlotId): boolean {
        const role = body.slots.at(slot).role;
        return is<SlotUse>(role) && role.same(temporarySlot) && this.access.reads.at(slot) === 1 && this.access.kept.at(slot) === 0;
    }

    // Nests as many of the last inputs as possible. The result is the time at which the expression of the operation starts.
    private nest(this: mut<NestingWalk>, body: BodyRows): uint32 {
        const count = this.inputs.count();
        // The last change of an input that the operation reads by itself, for the inputs before each position.
        let limits = new Uint32Vector(count);
        let limit: uint32 = 0;
        for (let position: uint32 = 0; position < count; position += 1) {
            limits.append(limit);
            const input = this.inputs.at(position);
            if (input.fixed || this.candidate(body, input.slot)) continue;
            const change = this.lastChange(input.slot);
            if (change > limit) limit = change;
        }
        let start = this.time;
        for (let position = count; position > 0; position -= 1) {
            const slot = this.inputs.at(position - 1).slot;
            if (!this.candidate(body, slot)) continue;
            if (this.ends.at(slot) !== start || this.starts.at(slot) <= limits.at(position - 1)) return start;
            this.nested.set(slot, 1);
            start = this.starts.at(slot);
        }
        return start;
    }

    // Remembers what the operation can change.
    private effect(this: mut<NestingWalk>, code: Verified, id: OperationId, operation: Operation): void {
        if (is<Call | Await | Yield>(operation)) this.outside = this.time;
        if (!is<Write>(operation)) return;
        const root = code.body.rows.places.at(operation.place).root;
        if (is<Id<Slot>>(root)) this.changed.set(root, this.time);
        // The release of the previous value can run a hook.
        if (code.facts.operations.at(id).previous.count !== 0) this.outside = this.time;
    }

    // The temporary that the block computes, if the block is nothing but the expression for it.
    private value(this: mut<NestingWalk>, code: Verified, block: Block): SlotId | null {
        const begin = this.time;
        const last = this.block(code, block);
        if (block.count === 0 || last !== begin) return null;
        const rows: borrow<BodyRows> = code.body.rows;
        const operation = rows.operations.at(rows.operation(block, block.count - 1)).operation;
        if (!is<Write>(operation)) return null;
        const place = rows.places.at(operation.place);
        const root = place.root;
        return is<Id<Slot>>(root) && place.steps.count === 0 ? root : null;
    }

    private choose(this: mut<NestingWalk>, code: Verified, choose: Choose, start: uint32): void {
        const yes = this.value(code, choose.yes);
        const no = this.value(code, choose.no);
        this.time += 1;
        if (yes === null || no === null || !yes.same(no) || this.access.writes.at(yes) !== 2) return;
        this.starts.set(yes, start);
        this.ends.set(yes, this.time);
    }

    private blocks(this: mut<NestingWalk>, code: Verified, operation: Operation): void {
        if (is<Scope>(operation)) this.block(code, operation.body);
        else if (is<Loop>(operation)) {
            this.block(code, operation.body);
            this.block(code, operation.step);
        } else if (is<Protect>(operation)) {
            this.block(code, operation.body);
            const handler = operation.handler;
            if (handler !== null) this.block(code, handler.body);
            const finalizer = operation.finalizer;
            if (finalizer !== null) this.block(code, finalizer.body);
        } else return;
        this.time += 1;
    }

    // The result is the time at which the expression of the last operation starts.
    block(this: mut<NestingWalk>, code: Verified, block: Block): uint32 {
        const rows: borrow<BodyRows> = code.body.rows;
        let start = this.time;
        for (let position: uint32 = 0; position < block.count; position += 1) {
            const id = rows.operation(block, position);
            const operation = rows.operations.at(id).operation;
            this.inputs.read(rows, operation);
            start = this.nest(rows);
            this.effect(code, id, operation);
            this.time += 1;
            if (is<Choose>(operation)) this.choose(code, operation, start);
            else this.blocks(code, operation);
            const result = resultOf(operation);
            if (result === null || this.access.writes.at(result) !== 1) continue;
            this.starts.set(result, start);
            this.ends.set(result, this.time);
        }
        return start;
    }
}

export class Nesting {
    private readonly walk: NestingWalk;

    constructor(code: Verified) {
        let walk = new NestingWalk(code);
        walk.block(code, code.body.root);
        this.walk = move(walk);
    }

    // Can the operation that writes this temporary be written at the use of it?
    nests(slot: SlotId): boolean { return this.walk.nested.at(slot) !== 0; }
}
