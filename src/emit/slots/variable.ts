import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { BodyRows } from "@core/bodies/body";
import { Begin, Complete } from "@core/operations/build";
import { Call, ValueTarget } from "@core/operations/call";
import { Choose, type Exit, Leave, Protect, ReturnExit } from "@core/operations/control";
import { Inputs, partSlots, resultOf, returnedTo } from "@core/bodies/inputs";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { Parts } from "@core/operations/parts";
import { ArmStep, ElementStep, type PlaceId } from "@core/storage/place";
import { type Continuation, Either, type ScopeExit } from "@core/bodies/release";
import { CaptureSlot, InputSlot, isResult, isTemporary, type Slot, type SlotId, SlotUse } from "@core/storage/slot";
import { Borrow, Copy, Write } from "@core/operations/transfer";
import { type borrow, Error, is, move, type mut, type uint32 } from "@platform/core";
import { LoanSources } from "@program/loans/sources";
import { type Outline, Spot } from "@program/rows/outline";
import type { Releases } from "@program/targets/releases";
import { plainType } from "../../layout/shape.js";
import { onlyArm } from "../../layout/union.js";
import { guarded, passes } from "../control/finalizer.js";
import type { Levels } from "./level.js";
import type { Literals } from "./literal.js";
import { Mentions } from "./mention.js";
import { nameOnly } from "../types/environment.js";
import type { Source } from "../frame/source.js";

// The operation behind which the releases of a way out are written: the outermost `try` with a finalizer that is inside of the
// scope and around the operation of the exit, or this operation.
function behind(source: Source, outline: Outline, exit: ScopeExit): OperationId {
    let result = exit.edge.operation;
    let block = outline.spot(result).block;
    while (block !== 0) {
        const owner = new Id<OperationRow>(outline.owner(block) - 1);
        if (source.defers(owner, exit.edge.way) && !outline.last(block) && !guarded(outline, owner, exit.scope)) result = owner;
        block = outline.spot(owner).block;
    }
    return result;
}

// Finds for every slot whether it has a variable, and where that is declared: in the innermost block that contains every
// use, before the first of them.
export class Variables {
    // One more than the block, or zero, and the position there.
    private blocks: Uint32Vector;
    private positions: Uint32Vector;
    // One more than the first operation that writes, or zero, and whether the slot is declared there.
    private writers: Uint32Vector;
    private starts: Uint32Vector;
    private reads: Uint32Vector;
    // By operation, the optional to take, or a mark on a choice around it. Empty without a candidate.
    private ends: Uint32Vector;
    // One for a result slot of which every write is followed by the return.
    private direct: Uint32Vector;
    // One for the error of a handler, which the `except` declares.
    private caught: Uint32Vector;
    // One for a temporary that is declared outside of the block that fills it.
    private spread: Uint32Vector;
    // Where each slot is used.
    mentions: Mentions;
    // Whether the operation does its part of a use after its point.
    private behind: boolean;

    constructor(source: Source, outline: Outline, levels: Levels, releases: Releases, literals: Literals) {
        const rows: borrow<BodyRows> = source.code.body.rows;
        const count = rows.slots.count();
        this.blocks = zeros(count);
        this.positions = zeros(count);
        this.writers = zeros(count);
        this.starts = zeros(count);
        this.reads = zeros(count);
        this.ends = zeros(0);
        this.direct = zeros(count);
        this.caught = zeros(count);
        this.spread = zeros(count);
        this.mentions = new Mentions();
        this.behind = false;
        this.operations(source, outline, levels, literals);
        for (let position: uint32 = 0; position < source.code.facts.exits.count(); position += 1) {
            const exit = source.code.facts.exits.at(new Id<ScopeExit>(position));
            const late = levels.operation(behind(source, outline, exit));
            this.exit(source, levels, releases, exit, late);
        }
        const left = this.left(source, outline, levels);
        this.outlast(source, outline, levels, left);
        for (let position: uint32 = 0; position < count; position += 1) if (this.first(source, levels, position)) this.starts.replace(position, 1);
        this.results(source, outline);
    }

    private operations(this: mut<Variables>, source: Source, outline: Outline, levels: Levels, literals: Literals): void {
        const rows: borrow<BodyRows> = source.code.body.rows;
        let inputs = new Inputs();
        for (let id = source.code.nextReached(0); id !== null; id = source.code.nextReached(id.position + 1)) {
            const operation = rows.operations.at(id).operation;
            const spot = levels.operation(id);
            const part = literals.has(id);
            // An object that is written as one call is there with its `Complete`.
            if (is<Complete>(operation) && part) {
                this.write(levels, operation.object, id);
                continue;
            }
            if (is<Begin>(operation) && part) continue;
            if (is<Copy>(operation) && this.ends.count() === 0 && canTake(source, operation) !== null) {
                this.ends = endings(source, outline);
            }
            // A named loan reads its place at the uses of the loan.
            if (is<Borrow>(operation) && source.named(operation.result) !== null) continue;
            inputs.read(rows, operation);
            this.behind = false;
            const object = part && is<Write>(operation) ? source.place(operation.place).root : null;
            const target = is<Call>(operation) ? operation.target : null;
            const direct = is<ValueTarget>(target) && nameOnly(source, target);
            for (let input: uint32 = direct ? 1 : 0; input < inputs.count(); input += 1) {
                const slot = inputs.at(input).slot;
                if (object === null || !is<Id<Slot>>(object) || !object.same(slot)) this.use(source, levels, slot, spot);
            }
            this.behind = true;
            const handler = is<Protect>(operation) ? operation.handler : null;
            if (handler !== null) this.caught.replace(handler.error.position, 1);
            const result = resultOf(operation);
            if (result !== null) this.write(levels, result, id);
            const back = returnedTo(operation);
            if (back !== null) this.mention(levels, back, spot);
            if (is<Leave>(operation)) this.through(source, outline, levels, id, operation.exit);
            if (is<Parts>(operation)) this.fill(levels, partSlots(rows, operation), id);
            if (!is<Write>(operation)) continue;
            const place = source.place(operation.place);
            const root = place.root;
            if (is<Id<Slot>>(root) && place.steps.count === 0) this.write(levels, root, id);
        }
    }

    // A result that passes a finalizer is there behind it.
    private through(this: mut<Variables>, source: Source, outline: Outline, levels: Levels, id: OperationId, exit: Exit): void {
        const value = is<ReturnExit>(exit) ? exit.value : null;
        if (value === null) return;
        let block = outline.spot(id).block;
        while (block !== 0) {
            const owner = new Id<OperationRow>(outline.owner(block) - 1);
            if (source.guards(owner) && !outline.last(block)) this.mention(levels, value, levels.operation(owner));
            block = outline.spot(owner).block;
        }
    }

    private fill(this: mut<Variables>, levels: Levels, slots: IdList<Slot>, id: OperationId): void {
        for (let position: uint32 = 0; position < slots.count(); position += 1) this.write(levels, slots.at(position), id);
    }

    // The releases on a way out use their owners after the operation, and those of a scope around a finalizer behind it.
    private exit(this: mut<Variables>, source: Source, levels: Levels, releases: Releases, exit: ScopeExit, late: Spot): void {
        this.behind = true;
        this.list(source, levels, releases, releases.of(exit.releases), late);
        const spot = levels.operation(exit.edge.operation);
        this.list(source, levels, releases, releases.of(source.code.facts.operations.at(exit.edge.operation).previous), spot);
    }

    private list(this: mut<Variables>, source: Source, levels: Levels, releases: Releases, first: uint32, spot: Spot): void {
        for (let list = first; list !== 0; list = releases.rest(list)) {
            const step = source.code.facts.releases.at(releases.first(list));
            if (is<Either>(step)) {
                this.list(source, levels, releases, releases.of(step.first), spot);
                this.list(source, levels, releases, releases.of(step.second), spot);
            } else this.place(source, levels, step.place, spot);
        }
    }

    private mention(this: mut<Variables>, levels: Levels, slot: SlotId, spot: Spot): void {
        this.mentions.add(slot, spot, this.behind);
        const block = this.blocks.at(slot.position);
        const joined = block === 0 ? spot : levels.join(new Spot(block - 1, this.positions.at(slot.position)), spot);
        this.blocks.replace(slot.position, joined.block + 1);
        this.positions.replace(slot.position, joined.position);
    }

    // A loan that only names a place uses what is in that place.
    private use(this: mut<Variables>, source: Source, levels: Levels, slot: SlotId, spot: Spot): void {
        this.reads.replace(slot.position, 1);
        this.mention(levels, slot, spot);
        const named = source.named(slot);
        if (named !== null) this.place(source, levels, named, spot);
    }

    private place(this: mut<Variables>, source: Source, levels: Levels, id: PlaceId, spot: Spot): void {
        const rows: borrow<BodyRows> = source.code.body.rows;
        const place = rows.places.at(id);
        const root = place.root;
        if (is<Id<Slot>>(root)) this.use(source, levels, root, spot);
        for (let position: uint32 = 0; position < place.steps.count; position += 1) {
            const step = rows.steps.at(rows.pool.at(place.steps, position));
            if (!is<ElementStep>(step)) continue;
            const index = step.index;
            if (is<Id<Slot>>(index)) this.use(source, levels, index, spot);
        }
    }

    private write(this: mut<Variables>, levels: Levels, slot: SlotId, id: OperationId): void {
        const spot = levels.operation(id);
        const first = this.writers.at(slot.position);
        if (first === 0 || spot.position < levels.operation(new Id<OperationRow>(first - 1)).position) {
            this.writers.replace(slot.position, id.position + 1);
        }
        this.mention(levels, slot, spot);
    }

    // One for each block out of which a loan goes, in a slot that is declared further out.
    private left(source: Source, outline: Outline, levels: Levels): Uint32Vector {
        const rows: borrow<BodyRows> = source.code.body.rows;
        let blocks = zeros(outline.count());
        for (let position: uint32 = 0; position < this.mentions.count(); position += 1) {
            const slot = this.mentions.slot(position);
            const row = rows.slots.at(slot);
            if (!this.mentions.behind(position) || isResult(row) || (row.content.owned() && !source.layout.reads(row.type))) continue;
            const home = this.blocks.at(slot.position) - 1;
            for (let spot = this.mentions.spot(position); spot.block !== home; spot = levels.around(spot)) blocks.replace(spot.block, 1);
        }
        return move(blocks);
    }

    // A temporary that is lent there has to be there as long as the loan.
    private outlast(this: mut<Variables>, source: Source, outline: Outline, levels: Levels, left: Uint32Vector): void {
        for (let position: uint32 = 0; position < this.blocks.count(); position += 1) {
            const id = new Id<Slot>(position);
            const slot = source.slot(id);
            if (this.blocks.at(position) === 0 || !isTemporary(slot) || !slot.content.owned() || !source.holds(id)) continue;
            const limit = levels.scope(outline, slot.scope);
            let spot = new Spot(this.blocks.at(position) - 1, this.positions.at(position));
            while (spot.block !== limit && left.at(spot.block) !== 0) spot = levels.around(spot);
            if (spot.block + 1 === this.blocks.at(position)) continue;
            this.spread.replace(position, 1);
            this.blocks.replace(position, spot.block + 1);
            this.positions.replace(position, spot.position);
        }
    }

    // Whether the slot is declared outside of the block that fills it, because a loan of it leaves the block.
    outlasts(slot: SlotId): boolean { return this.spread.at(slot.position) !== 0; }

    // Whether the first operation that writes the slot is where the slot is declared.
    private first(source: Source, levels: Levels, slot: uint32): boolean {
        if (this.writers.at(slot) === 0) return false;
        const id = new Id<OperationRow>(this.writers.at(slot) - 1);
        if (source.code.facts.operations.at(id).previous !== null) return false;
        const written = levels.operation(id);
        return written.block + 1 === this.blocks.at(slot) && written.position === this.positions.at(slot);
    }

    private results(this: mut<Variables>, source: Source, outline: Outline): void {
        const rows: borrow<BodyRows> = source.code.body.rows;
        const late = delayed(source, outline);
        for (let position: uint32 = 0; position < rows.slots.count(); position += 1) {
            if (!isResult(rows.slots.at(new Id<Slot>(position)))) continue;
            if (this.reads.at(position) === 0 && late.at(position) === 0) this.direct.replace(position, 1);
            // The return reads it.
            this.reads.replace(position, 1);
        }
    }

    // A copy that can take the optional ends its lifetime in the output.
    lastOptional(id: OperationId): SlotId | null {
        return this.settles(id) ? new Id<Slot>(this.ends.at(id.position) - 1) : null;
    }

    // Earlier operands must be read before a take, including when the take is in an arm of a choice.
    settles(id: OperationId): boolean { return this.ends.count() !== 0 && this.ends.at(id.position) !== 0; }

    // Whether something uses the value after it was written.
    read(slot: SlotId): boolean { return this.reads.at(slot.position) !== 0; }

    // Whether the value is written in the `return`.
    returned(slot: SlotId): boolean { return this.direct.at(slot.position) !== 0; }

    // Whether the slot has a variable of its own. An input has the one of the function.
    declared(source: Source, slot: SlotId): boolean {
        return this.caught.at(slot.position) === 0 && !source.nested(slot) && this.held(source, slot);
    }

    // Whether something has to hold the value, also of a temporary.
    private held(source: Source, slot: SlotId): boolean {
        if (!is<SlotUse>(source.slot(slot).role) || this.returned(slot) || !this.read(slot)) return false;
        return source.named(slot) === null && !source.pin(slot);
    }

    // Whether the slot can be a field of a frame.
    lasting(source: Source, slot: SlotId): boolean {
        if (is<InputSlot>(source.slot(slot).role)) return true;
        return this.held(source, slot) && (this.caught.at(slot.position) !== 0 || this.at(slot) !== null);
    }

    // Whether the variable is declared together with its first value.
    begins(slot: SlotId): boolean { return this.starts.at(slot.position) !== 0; }
    // Whether this operation gives it that value.
    beginsAt(slot: SlotId, id: OperationId): boolean { return this.begins(slot) && this.writers.at(slot.position) === id.position + 1; }

    // A slot from the list of mentions has a declaration point.
    home(slot: SlotId): Spot { return new Spot(this.blocks.at(slot.position) - 1, this.positions.at(slot.position)); }

    // Null for a slot that no operation mentions.
    at(slot: SlotId): Spot | null {
        const block = this.blocks.at(slot.position);
        return block === 0 ? null : this.home(slot);
    }
}

// The slots with a write that is not followed by the return of this slot, or with a finalizer in between.
function delayed(source: Source, outline: Outline): Uint32Vector {
    const rows: borrow<BodyRows> = source.code.body.rows;
    let result = zeros(rows.slots.count());
    for (let position: uint32 = 0; position < source.code.facts.continuations.count(); position += 1) {
        const value = source.code.facts.continuations.at(new Id<Continuation>(position)).value;
        if (value !== null) result.replace(value.position, 1);
    }
    for (let id = source.code.nextReached(0); id !== null; id = source.code.nextReached(id.position + 1)) {
        const operation = rows.operations.at(id).operation;
        const other = resultOf(operation);
        if (other !== null) result.replace(other.position, 1);
        if (is<Parts>(operation)) {
            const parts = partSlots(rows, operation);
            for (let part: uint32 = 0; part < parts.count(); part += 1) result.replace(parts.at(part).position, 1);
        }
        if (!is<Write>(operation)) continue;
        const place = rows.places.at(operation.place);
        const root = place.root;
        if (!is<Id<Slot>>(root)) throw new Error("Expected a write to a slot");
        const next = outline.following(rows, id);
        const given = next === null ? null : returnedSlot(rows, next);
        if (place.steps.count !== 0 || given === null || !given.same(root) || source.holds(root) || passes(source, outline, id)) result.replace(root.position, 1);
    }
    return move(result);
}

function returnedSlot(rows: BodyRows, id: OperationId): SlotId | null {
    const operation = rows.operations.at(id).operation;
    if (!is<Leave>(operation)) return null;
    const exit = operation.exit;
    return is<ReturnExit>(exit) ? exit.value : null;
}

// Only a whole optional in owned storage. A planned release still needs the owner on its way out.
function canTake(source: Source, operation: Copy): SlotId | null {
    if (operation.written || !source.slot(operation.result).content.owned() || source.named(operation.result) !== null) return null;
    const place = source.place(operation.place);
    const root = place.root;
    if (!is<Id<Slot>>(root) || place.steps.count !== 1 || plainType(source.program, place.type)) return null;
    const row = source.slot(root);
    if (!row.content.owned() || is<CaptureSlot>(row.role) || isResult(row) || source.layout.releasing.has(row.type)) return null;
    const rows: borrow<BodyRows> = source.code.body.rows;
    const step = rows.steps.at(rows.pool.at(place.steps, 0));
    return is<ArmStep>(step) && onlyArm(source.program, row.type) !== null ? root : null;
}

// The common answer includes the uses of loans and spare copies. Mark only its exact last read.
function endings(source: Source, outline: Outline): Uint32Vector {
    const rows: borrow<BodyRows> = source.code.body.rows;
    const loans = new LoanSources(source.program, source.layout.contents, source.code);
    const uses = loans.lastOperations(source.code, outline);
    let result = zeros(rows.operations.count());
    for (let slot: uint32 = 0; slot < uses.count(); slot += 1) {
        const last = uses.at(slot);
        if (last === 0) continue;
        const id = new Id<OperationRow>(last - 1);
        const operation = rows.operations.at(id).operation;
        if (!is<Copy>(operation)) continue;
        const owner = canTake(source, operation);
        if (owner === null || owner.position !== slot) continue;
        result.replace(id.position, slot + 1);
        const scope = outline.scope(source.slot(owner).scope);
        let block = outline.spot(id).block;
        while (block !== scope) {
            const around = new Id<OperationRow>(outline.owner(block) - 1);
            if (is<Choose>(rows.operations.at(around).operation)) result.replace(around.position, 1);
            block = outline.spot(around).block;
        }
    }
    return move(result);
}
