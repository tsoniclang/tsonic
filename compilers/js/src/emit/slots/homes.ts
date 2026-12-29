import { ExactBuilds } from "./arrays.js";
import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Body } from "@core/bodies/body";
import { ClosureBuild } from "@core/operations/build";
import { Leave, Protect } from "@core/operations/control";
import type { Operation, OperationId, OperationRow } from "@core/operations/operation";
import type { Parts } from "@core/operations/parts";
import { type Place, type PlaceId, selector, TargetStep } from "@core/storage/place";
import type { Waiting } from "@core/bodies/release";
import { Returning, Value } from "@core/bodies/ways";
import { isLocal, isResult, type Slot, type SlotId } from "@core/storage/slot";
import { Borrow, Copy, Move, Write } from "@core/operations/transfer";
import type { Verified } from "@core/bodies/verified";
import { partSlots, resultOf } from "@core/bodies/inputs";
import { inputSlot, replaces } from "../../layout/model/input.js";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import { replacedBy } from "../../layout/loans/place.js";
import { wholeSlot } from "@core/bodies/fillers";
import { slotRoot, storageDepth } from "../../layout/model/place.js";
import type { Projection } from "@program/targets/control/releases";
import { type Levels, Spot } from "./levels.js";
import { same } from "../adapters/helper.js";
import { finished, Literals } from "./literal.js";
import type { Outline } from "@program/rows/outline";
import { ActionReads } from "./actions.js";
import { directNext } from "../frame/next.js";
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
    const rows: borrow<Body> = source.code.body;
    const place = source.place(id);
    const root = slotRoot(place);
    const depth = storageDepth(rows, source.layout.shapes, place, source.slot(root).type);
    if (depth === 0) {
        return root;
    }
    const named = source.named(root);
    // Behind the loan are only arms of an untagged union.
    return depth === 1 && named !== null ? assigned(source, named) : null;
}

// The slots with a write that is not followed by the return of this slot, or with a finalizer in between.
function delayed(source: Source, literals: Literals): Uint32Vector {
    const code: borrow<Verified> = source.code;
    const rows: borrow<Body> = code.body;
    let result = zeros(rows.slotCount());
    for (let position: uint32 = 0; position < code.waitingCount(); position += 1) {
        const reason = code.waiting(new Id<Waiting>(position)).reason;
        if (!is<Returning>(reason)) {
            continue;
        }
        const value = reason.result;
        if (is<Value>(value) && source.layout.releasing.has(value.type)) {
            result.replace(value.slot.position, 1);
        }
    }
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const operation = rows.row(id).operation;
        if (literals.has(id)) {
            const built = builtObject(code.body, operation);
            if (built === null || isResult(rows.slot(built))) {
                continue;
            }
        }
        const other = resultOf(operation);
        if (other !== null) {
            result.replace(other.position, 1);
        }
        if (is<Parts>(operation)) {
            const parts = partSlots(rows, operation);
            for (let part: uint32 = 0; part < parts.count(); part += 1) {
                result.replace(parts.at(part).position, 1);
            }
        }
        if (!is<Write>(operation)) {
            continue;
        }
        const place = rows.place(operation.place);
        const root = slotRoot(place);
        const next = directNext(code, id);
        const given = next === null ? null : finished(rows.row(next).operation);
        if (place.steps.count !== 0 || given === null || !given.same(root)) {
            result.replace(root.position, 1);
        }
    }
    return move(result);
}

// Finds the home of every slot. An input, the error of a handler and a nested temporary have none.
export class Homes {
    readonly arrays: ExactBuilds;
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

    constructor(source: Source, projection: Projection, levels: Levels, outline: Outline) {
        this.arrays = new ExactBuilds(source);
        const code: borrow<Verified> = source.code;
        const slots = code.body.slotCount();
        this.blocks = zeros(slots);
        this.positions = zeros(slots);
        this.writes = zeros(slots);
        this.writers = zeros(slots);
        this.reads = zeros(slots);
        this.starts = zeros(slots);
        const uses = new ActionReads(code, projection, outline);
        this.literals = new Literals(source, uses, levels, outline);
        this.direct = zeros(slots);
        this.errors = zeros(slots);
        this.takers = zeros(slots);
        this.copies = zeros(slots);
        this.names = zeros(slots);
        this.placed = zeros(slots);
        this.passed = zeros(code.body.operationCount());
        this.operations(source, levels, uses);
        for (let position: uint32 = 0; position < slots; position += 1) {
            if (this.first(code, levels, position)) {
                this.starts.replace(position, 1);
            }
        }
        this.pass(source);
        const late = delayed(source, this.literals);
        for (let position: uint32 = 0; position < slots; position += 1) {
            if (!isResult(code.body.slot(new Id<Slot>(position)))) {
                continue;
            }
            if (this.reads.at(position) === 0 && late.at(position) === 0) {
                this.direct.replace(position, 1);
            }
            // The return reads it.
            this.reads.replace(position, 1);
        }
    }

    // Whether the first operation that writes the slot is where the slot is declared.
    private first(code: Verified, levels: Levels, slot: uint32): boolean {
        if (this.writers.at(slot) === 0) {
            return false;
        }
        const id = new Id<OperationRow>(this.writers.at(slot) - 1);
        // The release of an earlier value needs the variable.
        if (replaces(code, id)) {
            return false;
        }
        const written = levels.operation(id);
        return written.block + 1 === this.blocks.at(slot) && written.position === this.positions.at(slot);
    }

    // Looks for slots without a name that only pass their value on to one that is declared behind them.
    private pass(this: mut<Homes>, source: Source): void {
        const rows: borrow<Body> = source.code.body;
        for (let position: uint32 = 0; position < rows.slotCount(); position += 1) {
            const id = new Id<Slot>(position);
            const copy = this.copies.at(position);
            const alone =
                this.reads.at(position) === 1 && this.writes.at(position) === 1 && this.starts.at(position) !== 0;
            if (copy === 0 || !alone || source.name(id) !== null || source.addressed(id) || source.lent(id)) {
                continue;
            }
            const value = resultOf(rows.row(new Id<OperationRow>(copy - 1)).operation);
            if (value === null || this.reads.at(value.position) !== 1 || source.lent(value)) {
                continue;
            }
            const taker = this.takers.at(value.position);
            const name = taker === 0 ? null : this.declared(source, new Id<OperationRow>(taker - 1));
            if (name === null || this.blocks.at(name.position) !== this.blocks.at(position)) {
                continue;
            }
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
        const rows: borrow<Body> = source.code.body;
        const write = rows.row(id).operation;
        if (!is<Write>(write)) {
            throw new Error("Expected the write that takes the value");
        }
        const root = wholeSlot(rows, write.place);
        if (root === null || isResult(rows.slot(root))) {
            return null;
        }
        return this.starts.at(root.position) !== 0 && this.writers.at(root.position) === id.position + 1 ? root : null;
    }

    // The slot that gets a value for this one. Several can pass it on one after the other.
    receiver(slot: SlotId): SlotId {
        let last = slot.position;
        for (let next = this.names.at(last); next !== 0; next = this.names.at(last)) {
            last = next - 1;
        }
        return new Id<Slot>(last);
    }

    // Whether the value comes from a place of the program.
    placedValue(slot: SlotId): boolean {
        return this.placed.at(slot.position) !== 0;
    }

    // Whether the value went to its receiver already.
    done(id: OperationId): boolean {
        return this.passed.at(id.position) !== 0;
    }

    // Whether the operation is a part of an object that is written as one literal.
    reordered(end: OperationId): boolean {
        return this.literals.reordered(end);
    }
    fieldAt(end: OperationId, index: uint32): uint32 {
        return this.literals.fieldAt(end, index);
    }
    literalObject(rows: Body, id: OperationId): SlotId | null {
        return this.literals.has(id) ? builtObject(rows, rows.row(id).operation) : null;
    }
    literal(id: OperationId): boolean {
        return this.literals.has(id);
    }

    // Whether something uses the value after it was written.
    read(slot: SlotId): boolean {
        return this.reads.at(this.receiver(slot).position) !== 0;
    }

    // Whether the value is written in the `return` and the slot has no variable.
    returned(slot: SlotId): boolean {
        return this.direct.at(slot.position) !== 0;
    }

    // Whether the slot is the error of a handler.
    caught(slot: SlotId): boolean {
        return this.errors.at(slot.position) !== 0;
    }

    // Whether an operation writes the slot. An input has its value before.
    written(slot: SlotId): boolean {
        return this.writes.at(slot.position) !== 0;
    }

    // For a local counter these must be initialization and the step.
    counter(source: Source, place: PlaceId): boolean {
        const slot = assigned(source, place);
        if (slot === null || !isLocal(source.slot(slot)) || !source.slot(slot).content.owned()) {
            return false;
        }
        if (source.addressed(slot) || source.boxed(slot) || source.lent(slot)) {
            return false;
        }
        return this.writes.at(slot.position) === 2;
    }

    // Null for a slot that no operation mentions.
    at(slot: SlotId): Home | null {
        const block = this.blocks.at(slot.position);
        if (block === 0) {
            return null;
        }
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
        if (named !== null) {
            this.place(source, levels, named, spot);
        }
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
        for (let position: uint32 = 0; position < slots.count(); position += 1) {
            this.write(slots.at(position), levels, id);
        }
    }

    // The value of a whole slot, or of what a loan for reading refers to if the loan is the value itself.
    private copied(this: mut<Homes>, source: Source, place: Place, id: OperationId): void {
        const rows: borrow<Body> = source.code.body;
        const root = place.root;
        if (!is<Id<Slot>>(root) || place.steps.count > 1) {
            return;
        }
        if (place.steps.count === 1) {
            const step = rows.step(rows.at(place.steps, 0));
            if (!is<TargetStep>(step) || source.slot(root).content.mutable() || !same(source.layout, step.type)) {
                return;
            }
        }
        this.copies.replace(root.position, id.position + 1);
    }

    private operations(this: mut<Homes>, source: Source, levels: Levels, uses: ActionReads): void {
        const code: borrow<Verified> = source.code;
        const rows: borrow<Body> = code.body;
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            this.actionInputs(source, levels, uses, id);
            if (source.spared(id)) {
                continue;
            }
            const operation = rows.row(id).operation;
            const spot = levels.operation(id);
            const inputs = code.uses(id);
            const object = this.literalObject(rows, id);
            for (let input: uint32 = 0; input < inputs.count; input += 1) {
                const slot = inputSlot(code, code.use(code.at(inputs, input)));
                if (slot === null) {
                    continue;
                }
                const returned = is<Leave>(operation) ? finished(operation) : null;
                if (returned !== null && returned.same(slot) && isResult(rows.slot(slot))) {
                    this.mention(slot, levels, spot);
                    continue;
                }
                if (object === null || !slot.same(object)) {
                    this.use(source, slot, levels, spot);
                }
            }
            if (object !== null && !is<Write>(operation)) {
                this.write(object, levels, id);
            }
            if (is<ClosureBuild>(operation)) {
                this.captures(source, levels, operation, spot);
            }
            const handler = is<Protect>(operation) ? operation.handler : null;
            if (handler !== null) {
                this.errors.replace(handler.error.position, 1);
            }
            const result = resultOf(operation);
            if (result !== null && !this.literals.has(id)) {
                this.write(result, levels, id);
            }
            if (result !== null && is<Copy | Move | Borrow>(operation)) {
                this.placed.replace(result.position, 1);
            }
            const from = is<Copy>(operation) ? operation.place : is<Move>(operation) ? operation.place : null;
            if (from !== null) {
                this.copied(source, rows.place(from), id);
            }
            if (is<Parts>(operation)) {
                this.fill(partSlots(rows, operation), levels, id);
            }
            const loan = replacedBy(rows, operation);
            const named = loan === null ? null : source.named(loan);
            const replaced = named === null ? null : assigned(source, named);
            if (replaced !== null) {
                this.write(replaced, levels, id);
            }
            if (is<Write>(operation)) {
                const target = assigned(source, operation.place);
                if (target !== null) {
                    this.write(target, levels, id);
                }
                const value = operation.value;
                if (is<Id<Slot>>(value)) {
                    this.takers.replace(value.position, id.position + 1);
                }
            }
        }
    }

    // A change capture shares its root cell with the caller.
    private captures(this: mut<Homes>, source: Source, levels: Levels, build: ClosureBuild, spot: Spot): void {
        const rows: borrow<Body> = source.code.body;
        for (let position: uint32 = 0; position < build.captures.count; position += 1) {
            const id = rows.capture(rows.at(build.captures, position)).source;
            this.place(source, levels, id, spot);
        }
    }

    private place(this: mut<Homes>, source: Source, levels: Levels, id: PlaceId, spot: Spot): void {
        const rows: borrow<Body> = source.code.body;
        const place = rows.place(id);
        const root = place.root;
        if (is<Id<Slot>>(root)) {
            this.use(source, root, levels, spot);
        }
        for (let position: uint32 = 0; position < place.steps.count; position += 1) {
            const index = selector(rows.step(rows.at(place.steps, position)));
            if (index !== null) {
                this.use(source, index, levels, spot);
            }
        }
    }

    private actionInputs(this: mut<Homes>, source: Source, levels: Levels, uses: ActionReads, id: OperationId): void {
        const code: borrow<Verified> = source.code;
        for (let i = uses.first(id); i < uses.after(id); i += 1) {
            const action = uses.action(i);
            const spot = levels.outside(code.action(action).scope, levels.operation(id));
            const inputs = code.uses(action);
            for (let j: uint32 = 0; j < inputs.count; j += 1) {
                const slot = inputSlot(code, code.use(code.at(inputs, j)));
                if (slot !== null) {
                    this.use(source, slot, levels, spot);
                }
            }
        }
    }
}

// The object that an operation of a literal builds. `Begin` reads nothing.
function builtObject(body: Body, operation: Operation): SlotId | null {
    if (!is<Write>(operation)) {
        return finished(operation);
    }
    return slotRoot(body.place(operation.place));
}
