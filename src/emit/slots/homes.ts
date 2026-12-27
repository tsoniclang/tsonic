import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Body, BodyRows } from "@core/bodies/body";
import { ClosureBuild } from "@core/operations/build";
import { Protect } from "@core/operations/control";
import type { Operation, OperationId, OperationRow } from "@core/operations/operation";
import type { Parts } from "@core/operations/parts";
import { type Place, type PlaceId, selector, TargetStep } from "@core/storage/place";
import { type Continuation, Release, type ScopeExit } from "@core/bodies/release";
import { isLocal, isResult, type Slot, type SlotId } from "@core/storage/slot";
import { Borrow, Copy, Move, Write } from "@core/operations/transfer";
import type { Verified } from "@core/bodies/verified";
import { Inputs, partSlots, resultOf } from "@core/bodies/inputs";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import { replacedBy } from "../../layout/loans/place.js";
import { slotRoot, storageDepth, wholeSlot } from "../../layout/model/place.js";
import type { Exits } from "@program/targets/exits";
import type { Levels } from "./levels.js";
import { same } from "../adapters/helper.js";
import { finished, Literals } from "./literal.js";
import { type Outline, Spot } from "@program/rows/outline";
import type { Source } from "../frame/source.js";

// Where a slot is declared, and how.
export class Home implements ImplicitlyCopyable {
    readonly spot: Spot;
    // The operation there gives it its first value.
    readonly starts: boolean;
    // Nothing else writes it.
    readonly constant: boolean;

    constructor(spot: Spot, starts: boolean, constant: boolean) {
        this.spot = spot;
        this.starts = starts;
        this.constant = constant;
    }
}

// The variable that a write of the place assigns, or null. An arm of an untagged union is the variable itself.
function assigned(source: Source, id: PlaceId): SlotId | null {
    const rows: borrow<BodyRows> = source.code.body.rows;
    const place = source.place(id);
    const root = slotRoot(place);
    const depth = storageDepth(rows, source.layout.shapes, place, source.slot(root).type);
    if (depth === 0) return root;
    const named = source.named(root);
    // Behind the loan are only arms of an untagged union.
    return depth === 1 && named !== null ? assigned(source, named) : null;
}

// The slots with a write that is not followed by the return of this slot, or with a finalizer in between. A literal ends at
// the return.
function delayed(code: Verified, outline: Outline, literals: Literals): Uint32Vector {
    const rows: borrow<BodyRows> = code.body.rows;
    let result = zeros(rows.slots.count());
    for (let position: uint32 = 0; position < code.facts.continuations.count(); position += 1) {
        const value = code.facts.continuations.at(new Id<Continuation>(position)).value;
        if (value !== null) result.replace(value.position, 1);
    }
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const operation = rows.operations.at(id).operation;
        if (literals.has(id)) {
            const built = builtObject(code.body, operation);
            if (built === null || isResult(rows.slots.at(built))) continue;
        }
        const other = resultOf(operation);
        if (other !== null) result.replace(other.position, 1);
        if (is<Parts>(operation)) {
            const parts = partSlots(rows, operation);
            for (let part: uint32 = 0; part < parts.count(); part += 1) result.replace(parts.at(part).position, 1);
        }
        if (!is<Write>(operation)) continue;
        const place = rows.places.at(operation.place);
        const root = slotRoot(place);
        const next = outline.following(rows, id);
        const given = next === null ? null : finished(rows.operations.at(next).operation);
        if (place.steps.count !== 0 || given === null || !given.same(root)) result.replace(root.position, 1);
    }
    return move(result);
}

// Finds the home of every slot. An input, the error of a handler and a nested temporary have none.
export class Homes {
    // One more than the block of the first mention, or zero, and the position there.
    private blocks: Uint32Vector;
    private positions: Uint32Vector;
    // The number of writes, and one more than the first operation of this body that writes, or zero.
    private writes: Uint32Vector;
    private writers: Uint32Vector;
    // Whether that operation is where the slot is declared.
    private starts: Uint32Vector;
    private reads: Uint32Vector;
    private readonly literals: Literals;
    // One for a result slot of which every write is followed by the return.
    private direct: Uint32Vector;
    // One for the error of a handler. The `catch` declares it.
    private errors: Uint32Vector;
    // One more than the write that takes the slot as its value, or than the copy or move of the whole slot, or zero.
    private takers: Uint32Vector;
    private copies: Uint32Vector;
    // For a slot that only passes its value on one more than the one that gets it, or zero. One for an operation in between.
    private names: Uint32Vector;
    private passed: Uint32Vector;
    // One for the result of a copy, a move or a loan.
    private placed: Uint32Vector;

    constructor(source: Source, outline: Outline, exits: Exits, levels: Levels) {
        const code: borrow<Verified> = source.code;
        const slots = code.body.rows.slots.count();
        this.blocks = zeros(slots);
        this.positions = zeros(slots);
        this.writes = zeros(slots);
        this.writers = zeros(slots);
        this.reads = zeros(slots);
        this.starts = zeros(slots);
        this.literals = new Literals(source, outline, exits, levels);
        this.direct = zeros(slots);
        this.errors = zeros(slots);
        this.takers = zeros(slots);
        this.copies = zeros(slots);
        this.names = zeros(slots);
        this.placed = zeros(slots);
        this.passed = zeros(code.body.rows.operations.count());
        let uses = new Uses(source.releases.lists());
        this.operations(source, levels, uses);
        leaving(source, exits, levels, uses);
        this.releases(source, levels, uses);
        for (let position: uint32 = 0; position < slots; position += 1) if (this.first(code, levels, position)) this.starts.replace(position, 1);
        this.pass(source);
        const late = delayed(code, outline, this.literals);
        for (let position: uint32 = 0; position < slots; position += 1) {
            if (!isResult(code.body.rows.slots.at(new Id<Slot>(position)))) continue;
            if (this.reads.at(position) === 0 && late.at(position) === 0) this.direct.replace(position, 1);
            // The return reads it.
            this.reads.replace(position, 1);
        }
    }

    // Whether the first operation that writes the slot is where the slot is declared.
    private first(code: Verified, levels: Levels, slot: uint32): boolean {
        if (this.writers.at(slot) === 0) return false;
        const id = new Id<OperationRow>(this.writers.at(slot) - 1);
        // The release of an earlier value needs the variable.
        if (code.facts.operations.at(id).previous !== null) return false;
        const written = levels.operation(id);
        return written.block + 1 === this.blocks.at(slot) && written.position === this.positions.at(slot);
    }

    // Looks for slots without a name that only pass their value on to one that is declared behind them.
    private pass(this: mut<Homes>, source: Source): void {
        const rows: borrow<BodyRows> = source.code.body.rows;
        for (let position: uint32 = 0; position < rows.slots.count(); position += 1) {
            const id = new Id<Slot>(position);
            const copy = this.copies.at(position);
            const alone = this.reads.at(position) === 1 && this.writes.at(position) === 1 && this.starts.at(position) !== 0;
            if (copy === 0 || !alone || source.name(id) !== null || source.addressed(id) || source.lent(id)) continue;
            const value = resultOf(rows.operations.at(new Id<OperationRow>(copy - 1)).operation);
            if (value === null || this.reads.at(value.position) !== 1 || source.lent(value)) continue;
            const taker = this.takers.at(value.position);
            const name = taker === 0 ? null : this.declared(source, new Id<OperationRow>(taker - 1));
            if (name === null || this.blocks.at(name.position) !== this.blocks.at(position)) continue;
            this.names.replace(position, name.position + 1);
            this.passed.replace(copy - 1, 1);
            this.passed.replace(taker - 1, 1);
            const writer = this.writers.at(position);
            const place = this.positions.at(position);
            for (let next: uint32 = name.position + 1; next !== 0; next = this.names.at(next - 1)) {
                this.writers.replace(next - 1, writer);
                this.positions.replace(next - 1, place);
            }
        }
    }

    // The slot that is declared by this write, or null.
    private declared(source: Source, id: OperationId): SlotId | null {
        const rows: borrow<BodyRows> = source.code.body.rows;
        const write = rows.operations.at(id).operation;
        if (!is<Write>(write)) throw new Error("Expected the write that takes the value");
        const root = wholeSlot(rows.places.at(write.place));
        if (root === null || isResult(rows.slots.at(root))) return null;
        return this.starts.at(root.position) !== 0 && this.writers.at(root.position) === id.position + 1 ? root : null;
    }

    // The slot that gets a value for this one. Several can pass it on one after the other.
    receiver(slot: SlotId): SlotId {
        let last = slot.position;
        for (let next = this.names.at(last); next !== 0; next = this.names.at(last)) last = next - 1;
        return new Id<Slot>(last);
    }

    // Whether the value comes from a place of the program.
    placedValue(slot: SlotId): boolean { return this.placed.at(slot.position) !== 0; }

    // Whether the value went to its receiver already.
    done(id: OperationId): boolean { return this.passed.at(id.position) !== 0; }

    // Whether the operation is a part of an object that is written as one literal.
    reordered(end: OperationId): boolean { return this.literals.reordered(end); }
    priorWrite(id: OperationId): OperationId { return this.literals.previous(id); }
    literal(id: OperationId): boolean { return this.literals.has(id); }

    // Whether something uses the value after it was written.
    read(slot: SlotId): boolean { return this.reads.at(this.receiver(slot).position) !== 0; }

    // Whether the value is written in the `return` and the slot has no variable.
    returned(slot: SlotId): boolean { return this.direct.at(slot.position) !== 0; }

    // Whether the slot is the error of a handler.
    caught(slot: SlotId): boolean { return this.errors.at(slot.position) !== 0; }

    // Whether an operation writes the slot. An input has its value before.
    written(slot: SlotId): boolean { return this.writes.at(slot.position) !== 0; }

    // For a local counter these must be initialization and the step.
    counter(source: Source, place: PlaceId): boolean {
        const slot = assigned(source, place);
        if (slot === null || !isLocal(source.slot(slot)) || !source.slot(slot).content.owned()) return false;
        if (source.addressed(slot) || source.boxed(slot) || source.lent(slot)) return false;
        return this.writes.at(slot.position) === 2;
    }

    // Null for a slot that no operation mentions.
    at(slot: SlotId): Home | null {
        const block = this.blocks.at(slot.position);
        if (block === 0) return null;
        const spot = new Spot(block - 1, this.positions.at(slot.position));
        const starts = this.starts.at(slot.position) !== 0;
        return new Home(spot, starts, starts && this.writes.at(slot.position) === 1);
    }

    private mention(this: mut<Homes>, slot: SlotId, levels: Levels, spot: Spot): void {
        const block = this.blocks.at(slot.position);
        const joined = block === 0 ? spot : levels.join(new Spot(block - 1, this.positions.at(slot.position)), spot);
        this.blocks.replace(slot.position, joined.block + 1);
        this.positions.replace(slot.position, joined.position);
    }

    // A loan that only names a place reads that place.
    private use(this: mut<Homes>, source: Source, slot: SlotId, levels: Levels, spot: Spot): void {
        const count = this.reads.at(slot.position) + 1;
        this.reads.replace(slot.position, count);
        this.mention(slot, levels, spot);
        const named = source.named(slot);
        if (named !== null) this.place(source, levels, named, spot);
    }

    private write(this: mut<Homes>, slot: SlotId, levels: Levels, id: OperationId): void {
        const count = this.writes.at(slot.position) + 1;
        this.writes.replace(slot.position, count);
        const spot = levels.operation(id);
        const first = this.writers.at(slot.position);
        if (first === 0 || spot.position < levels.operation(new Id<OperationRow>(first - 1)).position) {
            this.writers.replace(slot.position, id.position + 1);
        }
        this.mention(slot, levels, spot);
    }

    private fill(this: mut<Homes>, slots: IdList<Slot>, levels: Levels, id: OperationId): void {
        for (let position: uint32 = 0; position < slots.count(); position += 1) this.write(slots.at(position), levels, id);
    }

    // The value of a whole slot, or of what a loan for reading refers to if the loan is the value itself.
    private copied(this: mut<Homes>, source: Source, place: Place, id: OperationId): void {
        const rows: borrow<BodyRows> = source.code.body.rows;
        const root = place.root;
        if (!is<Id<Slot>>(root) || place.steps.count > 1) return;
        if (place.steps.count === 1) {
            const step = rows.steps.at(rows.pool.at(place.steps, 0));
            if (!is<TargetStep>(step) || source.slot(root).content.mutable() || !same(source.layout, step.type)) return;
        }
        this.copies.replace(root.position, id.position + 1);
    }

    private operations(this: mut<Homes>, source: Source, levels: Levels, uses: mut<Uses>): void {
        const code: borrow<Verified> = source.code;
        const rows: borrow<BodyRows> = code.body.rows;
        let inputs = new Inputs();
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            if (source.spared(id)) continue;
            const operation = rows.operations.at(id).operation;
            const spot = levels.operation(id);
            inputs.read(rows, operation);
            const object = this.literals.has(id) ? builtObject(code.body, operation) : null;
            for (let input: uint32 = 0; input < inputs.count(); input += 1) {
                const slot = inputs.at(input).slot;
                if (object === null || !slot.same(object)) this.use(source, slot, levels, spot);
            }
            if (object !== null && !is<Write>(operation)) this.write(object, levels, id);
            if (is<ClosureBuild>(operation)) this.captures(source, levels, operation, spot);
            const handler = is<Protect>(operation) ? operation.handler : null;
            if (handler !== null) this.errors.replace(handler.error.position, 1);
            const result = resultOf(operation);
            if (result !== null && !this.literals.has(id)) this.write(result, levels, id);
            if (result !== null && is<Copy | Move | Borrow>(operation)) this.placed.replace(result.position, 1);
            const from = is<Copy>(operation) ? operation.place : is<Move>(operation) ? operation.place : null;
            if (from !== null) this.copied(source, rows.places.at(from), id);
            if (is<Parts>(operation)) this.fill(partSlots(rows, operation), levels, id);
            const loan = replacedBy(rows, operation);
            const named = loan === null ? null : source.named(loan);
            const replaced = named === null ? null : assigned(source, named);
            if (replaced !== null) this.write(replaced, levels, id);
            if (is<Write>(operation)) {
                const target = assigned(source, operation.place);
                if (target !== null) this.write(target, levels, id);
                const value = operation.value;
                if (is<Id<Slot>>(value)) this.takers.replace(value.position, id.position + 1);
                uses.add(levels, source.releases.of(code.facts.operations.at(id).previous), spot);
            }
        }
    }

    // A closure uses the captured place itself. If it replaces a whole variable, this is one more write.
    private captures(this: mut<Homes>, source: Source, levels: Levels, build: ClosureBuild, spot: Spot): void {
        const rows: borrow<BodyRows> = source.code.body.rows;
        for (let position: uint32 = 0; position < build.captures.count; position += 1) {
            const id = rows.captures.at(rows.pool.at(build.captures, position)).source;
            this.place(source, levels, id, spot);
            const place = rows.places.at(id);
            const root = slotRoot(place);
            if (!source.slot(root).content.owned() || source.boxed(root)) continue;
            if (storageDepth(rows, source.layout.shapes, place, source.slot(root).type) !== 0) continue;
            const node = source.layout.loans.capture(source.program, source.layout.bodies, build.body, position);
            if (!source.layout.loans.replaced(node)) continue;
            const count = this.writes.at(root.position) + 1;
            this.writes.replace(root.position, count);
        }
    }

    private place(this: mut<Homes>, source: Source, levels: Levels, id: PlaceId, spot: Spot): void {
        const rows: borrow<BodyRows> = source.code.body.rows;
        const place = rows.places.at(id);
        const root = place.root;
        if (is<Id<Slot>>(root)) this.use(source, root, levels, spot);
        for (let position: uint32 = 0; position < place.steps.count; position += 1) {
            const index = selector(rows.steps.at(rows.pool.at(place.steps, position)));
            if (index !== null) this.use(source, index, levels, spot);
        }
    }

    // The steps of a list are used at the first position of all lists that end with it. Those have larger numbers.
    private releases(this: mut<Homes>, source: Source, levels: Levels, uses: mut<Uses>): void {
        for (let list = source.releases.lists() - 1; list > 0; list -= 1) {
            const spot = uses.at(list);
            if (spot === null) continue;
            uses.add(levels, source.releases.rest(list), spot);
            const step = source.code.facts.releases.at(source.releases.first(list));
            if (is<Release>(step)) this.place(source, levels, step.place, spot);
            else {
                uses.add(levels, source.releases.of(step.first), spot);
                uses.add(levels, source.releases.of(step.second), spot);
            }
        }
    }
}

// For each list the first position from which it is used.
class Uses {
    // One more than the block, or zero, and the position there.
    private blocks: Uint32Vector;
    private positions: Uint32Vector;

    constructor(count: uint32) {
        this.blocks = zeros(count);
        this.positions = zeros(count);
    }

    at(list: uint32): Spot | null {
        const block = this.blocks.at(list);
        return block === 0 ? null : new Spot(block - 1, this.positions.at(list));
    }

    add(this: mut<Uses>, levels: Levels, list: uint32, spot: Spot): void {
        const known = this.at(list);
        const joined = known === null ? spot : levels.join(known, spot);
        this.blocks.replace(list, joined.block + 1);
        this.positions.replace(list, joined.position);
    }
}

// A release in place is at the operation that leaves. The `try` has all the others after it.
function leaving(source: Source, exits: Exits, levels: Levels, uses: mut<Uses>): void {
    const code: borrow<Verified> = source.code;
    for (let position: uint32 = 0; position < code.facts.exits.count(); position += 1) {
        const id = new Id<ScopeExit>(position);
        if (!exits.matters(id)) continue;
        const exit = code.facts.exits.at(id);
        const spot = levels.operation(exit.edge.operation);
        uses.add(levels, source.releases.of(exit.releases), levels.outside(exit.scope, spot));
    }
}

// The object that an operation of a literal builds. `Begin` reads nothing.
function builtObject(body: Body, operation: Operation): SlotId | null {
    if (!is<Write>(operation)) return finished(operation);
    return slotRoot(body.rows.places.at(operation.place));
}
